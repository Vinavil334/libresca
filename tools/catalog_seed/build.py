"""Builds the starter catalog (F1.14, ADR-0010) from the monthly Open Library dumps.

Picks the works people log and rate most, with a reserved share for those that have an
Italian edition, and writes one JSON object per work, most popular first. `load.py` puts
the file into the database. The dumps are read as streams and never saved: the editions
alone are 12 GB compressed. Expect 30-60 minutes; it runs on GitHub Actions.

    python tools/catalog_seed/build.py --dump 2026-11-30 --out catalog-seed.jsonl.gz

Only the standard library. The dumps are open data; descriptions copied from Wikipedia
(CC BY-SA) are dropped, as in packages/metadata/src/openlibrary.ts.
"""

from __future__ import annotations

import argparse
import gzip
import heapq
import json
import re
import sys
import time
import unicodedata
import urllib.request
import zlib
from collections import Counter
from collections.abc import Iterable, Iterator
from pathlib import Path

ITALIAN_PREFIXES = ("97888", "97912")
MAX_ITALIAN_EDITIONS = 3
MAX_OTHER_EDITIONS = 1
MAX_DESCRIPTION = 1500
# archive.org gives 10-25 MB/s, but now and then a connection stays far below for its whole life.
MIN_SPEED = 3_000_000  # bytes per second

# Compared with the ones in packages/metadata/src/text.ts.
ISO_639 = {
    "ita": "it", "eng": "en", "fre": "fr", "fra": "fr", "ger": "de", "deu": "de", "spa": "es", "por": "pt",
    "rus": "ru", "jpn": "ja", "chi": "zh", "zho": "zh", "dut": "nl", "nld": "nl", "swe": "sv", "lat": "la",
    "gre": "el", "ell": "el", "pol": "pl",
}  # fmt: skip
PARTICLES = {
    "da", "dal", "dalla", "de", "degli", "dei", "del", "della", "des", "di", "do", "dos", "du", "la", "le", "lo", "van", "von", "der", "den", "ten", "ter",
}  # fmt: skip

WORK_KEY = re.compile(rb'"/works/(OL\d+W)"')


# Reading the dumps ----------------------------------------------------------------


def stream(url: str, tries: int = 8) -> Iterator[bytes]:
    """The bytes of a URL. A connection that drops, or crawls, resumes from where it stopped."""
    offset = 0
    failures = 0
    while True:
        request = urllib.request.Request(url, headers={"User-Agent": "libresca-catalog-seed"})
        if offset:
            request.add_header("Range", f"bytes={offset}-")
        try:
            with urllib.request.urlopen(request, timeout=60) as response:
                if offset and response.status != 206:
                    raise RuntimeError("the server does not resume downloads")
                left = int(response.headers["Content-Length"])
                since, before = time.monotonic(), offset
                while left > 0:
                    chunk = response.read(min(1 << 20, left))
                    if not chunk:
                        raise OSError("connection closed early")
                    offset += len(chunk)
                    left -= len(chunk)
                    failures = 0
                    yield chunk
                    elapsed = time.monotonic() - since
                    if elapsed > 60:
                        if offset - before < MIN_SPEED * elapsed:
                            raise OSError(f"only {(offset - before) / elapsed / 1e6:.1f} MB/s")
                        since, before = time.monotonic(), offset
                return
        except OSError as error:
            failures += 1
            if failures >= tries:
                raise
            print(f"  retrying at {offset >> 20} MB: {error}", file=sys.stderr, flush=True)
            time.sleep(min(60, 2**failures))


def lines(chunks: Iterable[bytes]) -> Iterator[bytes]:
    """The lines of a gzip stream, which may have several members."""
    inflater = zlib.decompressobj(31)
    rest = b""
    for chunk in chunks:
        while chunk:
            text = rest + inflater.decompress(chunk)
            chunk = b""
            if inflater.eof:
                chunk = inflater.unused_data
                inflater = zlib.decompressobj(31)
            *full, rest = text.split(b"\n")
            yield from full
    if rest:
        yield rest


def record(line: bytes) -> dict:
    """The JSON of a dump line: type, key, revision, last_modified, JSON."""
    return json.loads(line.split(b"\t", 4)[4])


def progress(name: str, found: Iterable[bytes]) -> Iterator[bytes]:
    started = time.monotonic()
    count = 0
    for count, line in enumerate(found, 1):
        if count % 5_000_000 == 0:
            print(f"  {name}: {count:,} lines, {time.monotonic() - started:.0f}s", flush=True)
        yield line
    print(f"  {name}: {count:,} lines in {time.monotonic() - started:.0f}s", flush=True)


# Cleaning -------------------------------------------------------------------------


def clean(value: object) -> str:
    """Like `cleanText` in packages/domain: NFC, no control characters, single spaces."""
    if isinstance(value, dict):
        value = value.get("value")
    if not isinstance(value, str):
        return ""
    kept = "".join(c for c in value if c in "\t\n\r" or unicodedata.category(c) != "Cc")
    return " ".join(unicodedata.normalize("NFC", kept).split())


def book_title(value: object, prefix: object = "") -> str:
    """A title as it is printed: without catalogue marks such as "L' alchimista." or "The art of war ="."""
    title = f"{clean(prefix)} {clean(value)}".strip()
    title = re.sub(r"\s*\((italian|italiano|english|spanish|french|german)?\s*(edition|edizione)\)$", "", title, flags=re.I)
    title = re.sub(r"\s*[=/:;,]+$", "", title)
    title = re.sub(r"(?<=\w{3})(?<!\.)\.$", "", title)
    return re.sub(r"\b(l|un|dell|all|nell|sull|dall|d) ?(['’]) (?=\w)", r"\1\2", title, flags=re.I)


def match_key(value: str) -> str:
    """Lowercase, without accents or punctuation: for comparing, never for display."""
    plain = "".join(c for c in unicodedata.normalize("NFD", value) if not unicodedata.category(c).startswith("M"))
    return " ".join(re.sub(r"[\W_]+", " ", plain.lower()).split())


def isbn13(edition: dict) -> str | None:
    for value in edition.get("isbn_13") or []:
        digits = re.sub(r"\D", "", str(value))
        if len(digits) == 13 and digits.startswith(("978", "979")) and check_digit(digits[:12]) == digits[12]:
            return digits
    for value in edition.get("isbn_10") or []:
        digits = re.sub(r"[^\dX]", "", str(value).upper())
        if re.fullmatch(r"\d{9}[\dX]", digits):
            total = sum((10 - i) * (10 if c == "X" else int(c)) for i, c in enumerate(digits))
            if total % 11 == 0:
                body = "978" + digits[:9]
                return body + check_digit(body)
    return None


def check_digit(body: str) -> str:
    return str((10 - sum(int(c) * (3 if i % 2 else 1) for i, c in enumerate(body)) % 10) % 10)


def year(value: object, earliest: int = 1450) -> int | None:
    found = re.search(r"(?<!\d)(1[4-9]\d{2}|20\d{2})(?!\d)", value if isinstance(value, str) else "")
    return int(found[1]) if found and earliest <= int(found[1]) <= 2100 else None


def language(edition: dict) -> str | None:
    keys = [str(item.get("key", "")).rsplit("/", 1)[-1] for item in edition.get("languages") or [] if isinstance(item, dict)]
    if len(keys) != 1 or not re.fullmatch(r"[a-z]{3}", keys[0]) or keys[0] in ("und", "mul"):
        return None
    return ISO_639.get(keys[0], keys[0])


def book_format(value: object) -> str | None:
    key = match_key(value) if isinstance(value, str) else ""
    for name, words in (
        ("hardcover", r"hardcover|hardback|rilegato|cartonato"),
        ("paperback", r"paperback|softcover|brossura|tascabile"),
        ("ebook", r"ebook|e book|kindle|epub"),
        ("audiobook", r"audio|audiobook|audiolibro|cd"),
    ):
        if re.search(rf"\b({words})\b", key):
            return name
    return None


def is_latin(value: str) -> bool:
    return all("LATIN" in unicodedata.name(c, "") for c in value if c.isalpha())


def edition_row(edition: dict, popularity: int) -> dict | None:
    """What the catalog keeps of an edition, or None when it is not worth keeping."""
    code = isbn13(edition)
    title = book_title(edition.get("title"), edition.get("title_prefix"))
    if not code or not title or len(title) > 500:
        return None
    lang = language(edition)
    if lang is None and code.startswith(ITALIAN_PREFIXES):
        lang = "it"
    publishers = [clean(p) for p in edition.get("publishers") or []]
    pages = edition.get("number_of_pages")
    covers = [c for c in edition.get("covers") or [] if isinstance(c, int) and c > 0]
    row = {
        "ol": edition["key"].rsplit("/", 1)[-1],
        "title": title,
        "isbn13": code,
        "language": lang,
        "publisher": next((p for p in publishers if 0 < len(p) <= 200), None),
        "published_year": year(edition.get("publish_date")),
        "format": book_format(edition.get("physical_format")),
        "page_count": pages if isinstance(pages, int) and 1 <= pages <= 100_000 else None,
        "cover_id": str(covers[0]) if covers else None,
    }
    row["rank"] = (
        popularity * 2
        + 3 * bool(covers)
        + 2 * bool(row["page_count"])
        + bool(row["publisher"])
        + bool(row["published_year"])
        - 4 * (len(title) > 4 and title.isupper())
        - 3 * (row["format"] in ("ebook", "audiobook"))
    )
    return row


def is_italian(row: dict) -> bool:
    """Italian text with an Italian ISBN: a wrong language tag alone is not enough."""
    return row["language"] == "it" and row["isbn13"].startswith(ITALIAN_PREFIXES)


def description(value: object) -> str | None:
    if isinstance(value, dict):
        value = value.get("value")
    if not isinstance(value, str) or re.search(r"wikipedia", value, re.I):
        return None
    # Source notes after a rule ("----------") are links for Open Library's own pages.
    text = unicodedata.normalize("NFC", re.split(r"\n\s*-{4,}", value.replace("\r\n", "\n"))[0])
    text = "".join(c for c in text if c in "\t\n" or unicodedata.category(c) != "Cc").strip()
    if len(text) > MAX_DESCRIPTION:
        cut = text[:MAX_DESCRIPTION]
        end = max(cut.rfind(mark) for mark in (". ", ".\n", "! ", "? "))
        text = cut[: end + 1] + " […]" if end > MAX_DESCRIPTION // 2 else ""
    return text or None


def sort_name(name: str) -> str:
    """Like `authorSortName` in packages/domain."""
    words = name.split(" ")
    if "," in name or len(words) < 2:
        return name
    start = len(words) - 1
    while start > 1 and words[start - 1].lower() in PARTICLES:
        start -= 1
    return f"{' '.join(words[start:])}, {' '.join(words[:start])}"


def author_name(value: object) -> str:
    """ "Palermo, Antonio." and "Stefano Baldi (1961 -)" as people write them."""
    name = re.sub(r"\s*\((?:[^)]*\d{4}[^)]*)\)$", "", clean(value))
    parts = name.split(", ")
    if len(parts) == 2 and not re.search(r"\d|\b(jr|sr|ii|iii|phd|md|inc|ltd)\b", name, re.I):
        name = f"{parts[1].rstrip('.') if len(parts[1].rstrip('.').split()[-1]) > 2 else parts[1]} {parts[0]}"
    return name.strip()


def author_row(author: dict) -> dict | None:
    name = author_name(author.get("name"))
    if not name or len(name) > 200:
        return None
    others = [clean(n) for n in [author.get("personal_name"), *(author.get("alternate_names") or [])]]
    others = [n for n in others if 0 < len(n) <= 200]
    if not is_latin(name):
        # Open Library writes some authors in their own alphabet: the reader wants the other spelling.
        latin = next((n for n in others if is_latin(n) and "," not in n), None)
        if latin:
            others.insert(0, name)
            name = latin
    seen = {match_key(name)}
    alternates = []
    for other in others:
        # "Eco, Umberto" is the same spelling turned around.
        same = " ".join(sorted(match_key(other).split())) == " ".join(sorted(match_key(name).split()))
        if not same and match_key(other) not in seen and "," not in other:
            seen.add(match_key(other))
            alternates.append(other)
    return {
        "ol": author["key"].rsplit("/", 1)[-1],
        "name": name,
        "sort_name": sort_name(name),
        "alternate_names": alternates[:3],
    }


# Choosing -------------------------------------------------------------------------


def choose_editions(rows: list[dict]) -> list[dict]:
    """The best Italian editions first, then the best one in another language."""
    ranked = []
    for row in sorted(rows, key=lambda row: (-row["rank"], row["ol"])):
        # Open Library may have the same edition twice.
        if all(row["isbn13"] != other["isbn13"] for other in ranked):
            ranked.append(row)
    italian = [row for row in ranked if is_italian(row)][:MAX_ITALIAN_EDITIONS]
    # In another language, English is the one an Italian reader is likeliest to hold or type.
    others = sorted((row for row in ranked if row["language"] != "it"), key=lambda row: row["language"] != "en")
    return italian + others[: MAX_OTHER_EDITIONS if italian else MAX_OTHER_EDITIONS + 1]


def choose_works(popularity: Counter, italian: set[str], eligible: set[str], top: int, top_italian: int) -> list[str]:
    """The most read works overall, plus the most read among those with an Italian edition."""
    ranked = sorted(eligible, key=lambda key: (-popularity[key], key))
    chosen = set(ranked[:top])
    chosen.update([key for key in ranked if key in italian][:top_italian])
    return [key for key in ranked if key in chosen]


def compose(work: dict, editions: list[dict], authors: dict[str, dict], popularity: int) -> dict | None:
    keys = [
        str((entry.get("author") or {}).get("key", "")).rsplit("/", 1)[-1]
        for entry in work.get("authors") or []
        if isinstance(entry, dict) and isinstance(entry.get("author"), dict)
    ]
    people = [authors[key] for key in dict.fromkeys(keys) if key in authors][:5]
    if not people or not editions:
        return None
    # As when a person adds a book: the work carries the title of the edition they would hold.
    title = editions[0]["title"] if is_italian(editions[0]) else book_title(work.get("title")) or editions[0]["title"]
    return {
        "ol": work["key"].rsplit("/", 1)[-1],
        "title": title[:500],
        "first_published_year": year(work.get("first_publish_date"), 1400),
        "description": description(work.get("description")),
        "popularity": popularity,
        "authors": people,
        "editions": [{k: v for k, v in row.items() if k != "rank" and v is not None} for row in editions],
    }


def without_twins(books: Iterable[dict]) -> Iterator[dict]:
    """Open Library has the same book twice at times: the more popular one stays."""
    seen: set[tuple[str, str]] = set()
    isbns: set[str] = set()
    for book in books:
        key = (match_key(book["title"]), match_key(book["authors"][0]["name"]).split(" ")[-1])
        codes = {edition["isbn13"] for edition in book["editions"]}
        if key in seen or codes & isbns:
            continue
        seen.add(key)
        isbns |= codes
        yield book


# The passes over the dumps ---------------------------------------------------------


def count_popularity(reading_log: Iterable[bytes], ratings: Iterable[bytes]) -> tuple[Counter, Counter]:
    """How many people logged or rated each work, and each edition when they said which."""
    works: Counter = Counter()
    editions: Counter = Counter()
    for source in (reading_log, ratings):
        for line in source:
            fields = line.split(b"\t")
            works[fields[0].rsplit(b"/", 1)[-1].decode()] += 1
            if len(fields) > 1 and fields[1].startswith(b"/books/"):
                editions[fields[1].rsplit(b"/", 1)[-1].decode()] += 1
    return works, editions


def collect_editions(
    source: Iterable[bytes],
    popularity: Counter,
    edition_popularity: Counter,
    minimum: int,
    minimum_italian: int,
    covers: dict[str, str] | None = None,
) -> dict[str, list[dict]]:
    """The best few editions of every work popular enough, Italian ones with a lower bar.

    `covers` collects the cover of every Italian ISBN, whatever its work: SBN has none.
    """
    found: dict[str, list[dict]] = {}
    for line in source:
        if covers is not None and b'"covers"' in line and re.search(rb'"(97888|97912|978-88|979-12|88)', line):
            italian_cover(record(line), covers)
        match = WORK_KEY.search(line)
        if not match:
            continue
        key = match[1].decode()
        readers = popularity[key] if key in popularity else 0
        if readers < minimum and (readers < minimum_italian or b"/languages/ita" not in line and b'"97888' not in line):
            continue
        edition = record(line)
        row = edition_row(edition, edition_popularity[edition["key"].rsplit("/", 1)[-1]])
        if row:
            rows = found.setdefault(key, [])
            rows.append(row)
            if len(rows) > 60:
                found[key] = choose_editions(rows)
    return {key: choose_editions(rows) for key, rows in found.items()}


def italian_cover(edition: dict, covers: dict[str, str]) -> None:
    code = isbn13(edition)
    ids = [c for c in edition.get("covers") or [] if isinstance(c, int) and c > 0]
    if code and code.startswith(ITALIAN_PREFIXES) and ids:
        covers.setdefault(code, str(ids[0]))


def collect(source: Iterable[bytes], keys: set[str]) -> dict[str, dict]:
    wanted = {key.encode() for key in keys}
    found = {}
    for line in source:
        fields = line.split(b"\t", 2)
        if len(fields) == 3 and fields[1].rsplit(b"/", 1)[-1] in wanted:
            found[fields[1].rsplit(b"/", 1)[-1].decode()] = record(line)
    return found


def main() -> None:
    parser = argparse.ArgumentParser(description="Builds the starter catalog from the Open Library dumps")
    parser.add_argument("--dump", required=True, help="date of the dump, for example 2026-11-30")
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--covers", type=Path, help="also write the covers of the Italian editions here")
    parser.add_argument("--top", type=int, default=20_000, help="most read works overall")
    parser.add_argument("--min-italian", type=int, default=1, help="readers a work with an Italian edition needs")
    parser.add_argument("--top-italian", type=int, default=30_000, help="most read works with an Italian edition")
    args = parser.parse_args()

    def dump(name: str) -> Iterator[bytes]:
        item = f"ol_dump_{args.dump}"
        return progress(name, lines(stream(f"https://archive.org/download/{item}/ol_dump_{name}_{args.dump}.txt.gz")))

    popularity, edition_popularity = count_popularity(dump("reading-log"), dump("ratings"))
    # Editions decide which works are eligible, so keep some more than the works wanted.
    cut = heapq.nlargest(args.top * 2, popularity.values())
    minimum = max(3, cut[-1] if cut else 0)
    print(f"{len(popularity):,} works logged; at least {minimum} readers, {args.min_italian} with an Italian edition", flush=True)

    covers: dict[str, str] = {}
    editions = collect_editions(dump("editions"), popularity, edition_popularity, minimum, args.min_italian, covers)
    if args.covers:
        with gzip.open(args.covers, "wt", encoding="utf-8") as out:
            for code, cover in covers.items():
                out.write(json.dumps({"isbn13": code, "cover_id": cover}) + "\n")
        print(f"{len(covers):,} Italian editions with a cover", flush=True)
    italian = {key for key, rows in editions.items() if rows and is_italian(rows[0])}
    chosen = choose_works(popularity, italian, {key for key, rows in editions.items() if rows}, args.top, args.top_italian)
    print(f"{len(editions):,} works with editions, {len(italian):,} in Italian, {len(chosen):,} chosen", flush=True)

    works = collect(dump("works"), set(chosen))
    author_keys = {
        str(entry["author"].get("key", "")).rsplit("/", 1)[-1]
        for work in works.values()
        for entry in work.get("authors") or []
        if isinstance(entry, dict) and isinstance(entry.get("author"), dict)
    }
    authors = {key: row for key, value in collect(dump("authors"), author_keys).items() if (row := author_row(value))}

    books = (compose(works[key], editions[key], authors, popularity[key]) for key in chosen if key in works)
    total = in_italian = rows = 0
    with gzip.open(args.out, "wt", encoding="utf-8") as out:
        for book in without_twins(book for book in books if book):
            out.write(json.dumps(book, ensure_ascii=False, separators=(",", ":")) + "\n")
            total += 1
            rows += len(book["editions"])
            in_italian += book["editions"][0].get("language") == "it"
    print(f"{total:,} works written, {in_italian:,} with an Italian edition, {rows:,} editions", flush=True)


if __name__ == "__main__":
    main()
