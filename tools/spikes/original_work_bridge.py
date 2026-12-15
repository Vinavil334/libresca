"""Spike F1.13: a bridge from an Italian translation to its original work.

For the Italian editions in the Goodreads export, asks each open source whether it
knows the original work: original title, original language, year of first
publication, a description of the work and its genres. Prints ONLY aggregate
numbers: no title, author or ISBN from the export is ever printed.

Sources:
- OPAC SBN: the "Titolo originale" / "Traduzione di" notes of the edition.
- Open Library: the work of the edition (title, first publish year, subjects,
  description), or a search by author and title when the edition is missing.
- Inventaire: the edition by ISBN and its work, often linked to Wikidata.
- Wikidata: the work, through the Open Library work ID (P648) or Inventaire.
- thingISBN (LibraryThing): other ISBNs of the same work, if the service answers.

The Goodreads "Original Publication Year" is the only ground truth in the export:
the years found are compared with it.

Raw responses are cached in data/private/spike-f113-cache/ (git-ignored).

Usage (from the repo root, standard library only):

    python tools/spikes/original_work_bridge.py [--csv PATH] [--n 60] [--seed 2026] [--skip thingisbn]

Throwaway code: it does not belong to packages/ and is not tested.
"""

from __future__ import annotations

import argparse
import random
import re
import sys
import urllib.parse
from dataclasses import dataclass, field
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import metadata_coverage as base  # noqa: E402  (shared helpers of spike F0.2)
from metadata_coverage import Book, http_json, main_title, pct, title_matches  # noqa: E402

base.CACHE = base.PRIVATE / "spike-f113-cache"
base.MIN_INTERVAL.update(
    {
        "inventaire.io": 0.5,
        "query.wikidata.org": 1.0,
        "www.wikidata.org": 0.5,
        "www.librarything.com": 1.0,
    }
)

SOURCES = ("sbn", "openlibrary", "inventaire", "wikidata", "thingisbn")
LABELS = {
    "sbn": "SBN",
    "openlibrary": "Open Library",
    "inventaire": "Inventaire",
    "wikidata": "Wikidata",
    "thingisbn": "thingISBN",
}
FIELDS = ("found", "original_title", "language", "year", "year_ok", "description", "genres")
FIELD_LABELS = {
    "found": "opera trovata",
    "original_title": "titolo originale",
    "language": "lingua originale",
    "year": "anno prima uscita",
    "year_ok": "anno = Goodreads",
    "description": "descrizione opera",
    "genres": "generi/soggetti",
}


@dataclass
class Bridge:
    found: bool = False
    original_title: str | None = None
    language: str | None = None
    year: int | None = None
    description: bool = False
    genres: int = 0
    wikidata: str | None = None
    ol_work: str | None = None
    notes: set[str] = field(default_factory=set)


@dataclass
class Entry:
    book: Book
    original_year: int | None


def read_entries(csv_path: Path) -> list[Entry]:
    import csv

    books, _ = base.read_books(csv_path)
    years: dict[str, int | None] = {}
    with csv_path.open(encoding="utf-8-sig", newline="") as handle:
        for row in csv.DictReader(handle):
            code = base.isbn13(row.get("ISBN13")) or base.isbn13(row.get("ISBN"))
            if code:
                years[code] = base.to_int(row.get("Original Publication Year"))
    unique = {b.isbn: b for b in books if b.italian}
    return [Entry(book, years.get(isbn)) for isbn, book in unique.items()]


def year_of(value: object) -> int | None:
    match = re.search(r"(\d{4})", str(value or ""))
    return int(match.group(1)) if match else None


def different_title(italian: str, candidate: str | None) -> bool:
    """A candidate counts as an original title only when it is not the Italian title again."""
    return bool(candidate) and not title_matches(italian, candidate)


# ---------------------------------------------------------------- sources

ORIGINAL_RE = re.compile(
    r"(?:tit(?:olo|\.)\s*orig(?:inale|\.)?|traduzione\s+(?:di|dell[a'’]?\s*opera)|trad\.\s*di)\s*[:.]?\s*(.+)",
    re.IGNORECASE,
)


def strings(value: object) -> list[str]:
    if isinstance(value, str):
        return [value]
    if isinstance(value, dict):
        return [s for v in value.values() for s in strings(v)]
    if isinstance(value, list):
        return [s for v in value for s in strings(v)]
    return []


def fetch_sbn(entry: Entry) -> Bridge:
    result = Bridge()
    search = http_json(f"https://opac.sbn.it/opacmobilegw/search.json?isbn={entry.book.isbn}", "sbn") or {}
    records = [r for r in search.get("briefRecords") or [] if r.get("tipo", "").lower().startswith("testo")]
    if not records:
        return result
    full = (
        http_json(
            "https://opac.sbn.it/opacmobilegw/full.json?bid="
            + urllib.parse.quote(records[0]["codiceIdentificativo"]),
            "sbn",
        )
        or {}
    )
    for text in strings(full):
        match = ORIGINAL_RE.search(text)
        if match:
            title = re.split(r"\s[/;]\s|\.\s*-\s", match.group(1))[0].strip(" .")
            if different_title(entry.book.title, title):
                result.found = True
                result.original_title = title
                break
    # SBN has a language field for the edition; "lingua originale" sometimes appears in notes.
    for text in strings(full):
        match = re.search(r"lingua\s+originale\s*:?\s*(\w+)", text, re.IGNORECASE)
        if match:
            result.language = match.group(1).lower()
            result.found = True
            break
    return result


def ol_work_bridge(work_key: str, result: Bridge, italian_title: str) -> None:
    work = http_json(f"https://openlibrary.org{work_key}.json", "openlibrary") or {}
    if not work:
        return
    result.found = True
    result.ol_work = work_key.rsplit("/", 1)[-1]
    if different_title(italian_title, work.get("title")):
        result.original_title = work.get("title")
    result.description = bool(work.get("description"))
    result.genres = len(work.get("subjects") or [])
    result.year = year_of(work.get("first_publish_date"))
    search = (
        http_json(
            "https://openlibrary.org/search.json?fields=key,first_publish_year,language&q="
            + urllib.parse.quote(f"key:{work_key}"),
            "openlibrary",
        )
        or {}
    )
    doc = (search.get("docs") or [{}])[0]
    result.year = result.year or doc.get("first_publish_year")
    languages = [lang for lang in doc.get("language") or [] if lang != "ita"]
    if languages:
        # Open Library lists every language of every edition: a hint, not the original language.
        result.language = languages[0]
        result.notes.add("language_is_hint")


def fetch_openlibrary(entry: Entry) -> Bridge:
    result = Bridge()
    edition = http_json(f"https://openlibrary.org/isbn/{entry.book.isbn}.json", "openlibrary") or {}
    if edition.get("translation_of") and different_title(entry.book.title, edition["translation_of"]):
        result.original_title = edition["translation_of"]
        result.notes.add("translation_of")
    for language in edition.get("translated_from") or []:
        result.language = language.get("key", "").rsplit("/", 1)[-1] or None
    works = edition.get("works") or []
    if works:
        saved = (result.original_title, result.language)
        ol_work_bridge(works[0]["key"], result, entry.book.title)
        result.original_title = saved[0] or result.original_title
        if saved[1]:
            result.language = saved[1]
            result.notes.discard("language_is_hint")
        return result
    # No edition: search the work by author and Italian title.
    query = urllib.parse.urlencode(
        {"title": main_title(entry.book.title), "author": entry.book.surname, "fields": "key,title", "limit": 3}
    )
    search = http_json(f"https://openlibrary.org/search.json?{query}", "openlibrary") or {}
    docs = search.get("docs") or []
    if docs:
        result.notes.add("by_search")
        ol_work_bridge(docs[0]["key"], result, entry.book.title)
    return result


def wikidata_work(qid: str, result: Bridge, italian_title: str) -> None:
    data = http_json(
        f"https://www.wikidata.org/wiki/Special:EntityData/{qid}.json",
        "wikidata",
    ) or {}
    entity = (data.get("entities") or {}).get(qid) or {}
    claims = entity.get("claims") or {}
    if not claims:
        return

    def values(prop: str) -> list:
        return [
            c.get("mainsnak", {}).get("datavalue", {}).get("value")
            for c in claims.get(prop, [])
            if c.get("mainsnak", {}).get("datavalue")
        ]

    result.found = True
    result.wikidata = qid
    titles = values("P1476")  # monolingual title of the work
    if titles and different_title(italian_title, titles[0].get("text")):
        result.original_title = titles[0].get("text")
        result.language = titles[0].get("language")
    languages = values("P407")
    if languages and not result.language:
        result.language = languages[0].get("id")
        result.notes.add("language_as_qid")
    dates = values("P577")
    if dates:
        result.year = year_of(dates[0].get("time"))
    result.genres = len(values("P136")) + len(values("P921"))
    result.description = False  # Wikidata has short descriptions, not a synopsis.


def fetch_inventaire(entry: Entry) -> Bridge:
    result = Bridge()
    uri = f"isbn:{entry.book.isbn}"
    data = http_json(f"https://inventaire.io/api/entities?action=by-uris&uris={uri}", "inventaire") or {}
    entities = data.get("entities") or {}
    edition = next(iter(entities.values()), None) if entities else None
    if not edition:
        return result
    work_uris = (edition.get("claims") or {}).get("wdt:P629") or []
    if not work_uris:
        return result
    work_uri = work_uris[0]
    works = http_json(
        f"https://inventaire.io/api/entities?action=by-uris&uris={urllib.parse.quote(work_uri)}", "inventaire"
    ) or {}
    work = (works.get("entities") or {}).get(work_uri) or next(iter((works.get("entities") or {}).values()), {})
    if not work:
        return result
    result.found = True
    if work_uri.startswith("wd:"):
        result.wikidata = work_uri[3:]
    claims = work.get("claims") or {}
    labels = work.get("labels") or {}
    original_language = (claims.get("wdt:P407") or [None])[0]
    result.language = original_language
    titles = claims.get("wdt:P1476") or []
    candidate = titles[0] if titles else next((v for k, v in labels.items() if k != "it"), None)
    if different_title(entry.book.title, candidate):
        result.original_title = candidate
    dates = claims.get("wdt:P577") or []
    result.year = year_of(dates[0]) if dates else None
    result.genres = len(claims.get("wdt:P136") or []) + len(claims.get("wdt:P921") or [])
    result.description = bool(work.get("description"))
    return result


def fetch_thingisbn(entry: Entry) -> Bridge:
    """thingISBN answers with XML: http_json cannot read it, so this one uses urllib directly."""
    import urllib.request

    result = Bridge()
    request = urllib.request.Request(
        f"https://www.librarything.com/api/thingISBN/{entry.book.isbn}",
        headers={"User-Agent": base.user_agent()},
    )
    try:
        with urllib.request.urlopen(request, timeout=base.TIMEOUT) as response:
            text = response.read().decode("utf-8", "replace")
    except Exception:  # noqa: BLE001 - the spike only wants to know whether it answers
        base.stats_http.setdefault("thingisbn", {"requests": 0, "errors": 0})["errors"] += 1
        return result
    base.stats_http.setdefault("thingisbn", {"requests": 0, "errors": 0})["requests"] += 1
    others = {base.isbn13(code) for code in re.findall(r"<isbn>([0-9Xx]+)</isbn>", text)} - {None, entry.book.isbn}
    if others:
        result.found = True
        if any(not base.is_italian(code) for code in others if code):
            result.notes.add("foreign_isbn")
    return result


# ---------------------------------------------------------------- report


def year_ok(entry: Entry, bridge: Bridge) -> bool:
    return bool(entry.original_year and bridge.year and abs(entry.original_year - bridge.year) <= 1)


def value(entry: Entry, bridge: Bridge, fld: str) -> bool:
    if fld == "year_ok":
        return year_ok(entry, bridge)
    if fld == "genres":
        return bridge.genres > 0
    return bool(getattr(bridge, fld))


def report(entries: list[Entry], results: dict[str, dict[str, Bridge]]) -> None:
    active = [s for s in SOURCES if s in results]
    translated = [
        e
        for e in entries
        if e.book.has_additional_authors or any(results[s][e.book.isbn].original_title for s in active)
    ]
    groups = {"Edizioni italiane": entries, "Probabili traduzioni": translated}

    print("\n=== Campione ===")
    print(f"edizioni italiane: {len(entries)}")
    print(f"con 'Original Publication Year' diverso dall'anno dell'edizione: "
          f"{sum(1 for e in entries if e.original_year and e.book.year and e.original_year != e.book.year)}")
    print(f"probabili traduzioni (Additional Authors o un titolo originale trovato): {len(translated)}")

    for name, group in groups.items():
        if not group:
            continue
        print(f"\n=== {name} ({len(group)}) ===")
        print(f"{'campo':<20}" + "".join(f"{LABELS[s]:>18}" for s in active) + f"{'insieme':>18}")
        for fld in FIELDS:
            row = f"{FIELD_LABELS[fld]:<20}"
            base_group = [e for e in group if e.original_year] if fld == "year_ok" else group
            for source in active:
                hits = sum(1 for e in base_group if value(e, results[source][e.book.isbn], fld))
                row += f"{pct(hits, len(base_group)):>18}"
            hits = sum(1 for e in base_group if any(value(e, results[s][e.book.isbn], fld) for s in active))
            row += f"{pct(hits, len(base_group)):>18}"
            print(row)
        row = f"{'anno ≠ Goodreads':<20}"
        for source in active:
            wrong = [
                e
                for e in group
                if e.original_year and results[source][e.book.isbn].year and not year_ok(e, results[source][e.book.isbn])
            ]
            row += f"{len(wrong):>18}"
        print(row)

    print("\n=== Accordo tra le fonti sul titolo originale (probabili traduzioni) ===")
    for i, a in enumerate(active):
        for b in active[i + 1 :]:
            both = [
                e
                for e in translated
                if results[a][e.book.isbn].original_title and results[b][e.book.isbn].original_title
            ]
            same = sum(
                1
                for e in both
                if title_matches(results[a][e.book.isbn].original_title or "", results[b][e.book.isbn].original_title)
            )
            if both:
                print(f"{LABELS[a]} / {LABELS[b]}: {same} uguali su {len(both)}")

    print("\n=== Ponti verso Wikidata ===")
    for source in ("openlibrary", "inventaire", "wikidata"):
        if source in results:
            print(f"{LABELS[source]:<14} con QID: {sum(1 for e in entries if results[source][e.book.isbn].wikidata)}")

    if "openlibrary" in results:
        ol = results["openlibrary"]
        print("\n=== Diagnostica Open Library ===")
        print(f"opera trovata cercando autore e titolo (edizione assente): {sum(1 for e in entries if 'by_search' in ol[e.book.isbn].notes)}")
        print(f"edizioni con translation_of: {sum(1 for e in entries if 'translation_of' in ol[e.book.isbn].notes)}")
        print(f"lingua solo come indizio (lingue delle edizioni): {sum(1 for e in entries if 'language_is_hint' in ol[e.book.isbn].notes)}")
    if "thingisbn" in results:
        ti = results["thingisbn"]
        print("\n=== thingISBN ===")
        print(f"con almeno un ISBN straniero della stessa opera: {sum(1 for e in entries if 'foreign_isbn' in ti[e.book.isbn].notes)}")

    print("\n=== Richieste HTTP (escluse quelle servite dalla cache) ===")
    for source in ("sbn", "openlibrary", "inventaire", "wikidata", "thingisbn"):
        counters = base.stats_http.get(source, {"requests": 0, "errors": 0})
        print(f"{LABELS[source]:<14} richieste: {counters['requests']}, errori: {counters['errors']}")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--csv", help="percorso dell'export Goodreads")
    parser.add_argument("--n", type=int, default=60, help="edizioni italiane nel campione")
    parser.add_argument("--seed", type=int, default=2026)
    parser.add_argument("--skip", nargs="*", default=[], choices=SOURCES, help="fonti da saltare")
    args = parser.parse_args()

    for stream in (sys.stdout, sys.stderr):
        stream.reconfigure(encoding="utf-8")
    base.load_env_file_values()
    entries = read_entries(base.find_csv(args.csv))
    random.Random(args.seed).shuffle(entries)
    entries = entries[: args.n]
    if not entries:
        sys.exit("Nessuna edizione italiana con ISBN valido nell'export")

    results: dict[str, dict[str, Bridge]] = {}
    for source, fetch in (
        ("sbn", fetch_sbn),
        ("openlibrary", fetch_openlibrary),
        ("inventaire", fetch_inventaire),
        ("thingisbn", fetch_thingisbn),
    ):
        if source in args.skip:
            continue
        print(f"{LABELS[source]}…", file=sys.stderr)
        results[source] = {e.book.isbn: fetch(e) for e in entries}

    if "wikidata" not in args.skip:
        print("Wikidata…", file=sys.stderr)
        results["wikidata"] = {}
        for e in entries:
            bridge = Bridge()
            qid = results.get("inventaire", {}).get(e.book.isbn, Bridge()).wikidata
            ol_work = results.get("openlibrary", {}).get(e.book.isbn, Bridge()).ol_work
            if not qid and ol_work:
                query = f'SELECT ?w WHERE {{ ?w wdt:P648 "{ol_work}" }} LIMIT 1'
                data = http_json(
                    "https://query.wikidata.org/sparql?format=json&query=" + urllib.parse.quote(query), "wikidata"
                ) or {}
                rows = (data.get("results") or {}).get("bindings") or []
                if rows:
                    qid = rows[0]["w"]["value"].rsplit("/", 1)[-1]
                    bridge.notes.add("via_ol")
            if qid:
                wikidata_work(qid, bridge, e.book.title)
            results["wikidata"][e.book.isbn] = bridge

    report(entries, results)


if __name__ == "__main__":
    main()
