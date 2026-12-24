"""Finds the Italian editions and books the starter catalog lacks (F1.15, F1.16, ADR-0010), in SBN.

Open Library knows few Italian editions, so many famous books were seeded with the English one
alone. For the best known of them this asks SBN, the catalogue of the Italian libraries (CC0),
for the title and the author: SBN also searches the original title of a translation, so "Gone
Girl" finds "L'amore bugiardo". It asks at most one request a second, saves as it goes and
starts again from where it stopped.

    cd ml && SUPABASE_DB_URL=postgresql://… uv run python ../tools/catalog_seed/italian.py --by original --works 5000

`--by title` asks with the Italian title Wikidata gives, for "Il giovane Holden" and the other
translations SBN does not link to their original title. `--by author` adds the books of Italian
authors that have a page on the Italian Wikipedia and are not in the catalog.

The log is public: counts and sizes only.
"""

from __future__ import annotations

import argparse
import itertools
import json
import os
import re
import sys
import time
import urllib.parse
import urllib.request
from collections import Counter
from collections.abc import Callable
from pathlib import Path

import build
import wikidata

BASE = "https://opac.sbn.it/opacmobilegw/"
INTERVAL = 1.0  # seconds between two requests
BATCH = 25
MAX_EDITIONS = 2
PAGE = 20  # records in an answer of SBN
MAX_PAGES = 3
# Printed with the title of the book, but not the book.
NOT_THE_BOOK = re.compile(
    r"\b(workbook|agenda|calendario|quaderno|diario|taccuino|graphic novel|fumett\w+|colorare|cofanetto|guida alla lettura|audiolibro)\b", re.I
)
ADAPTED = re.compile(r"\b(adattament\w+|sceneggiatura|disegni|riduzione|comics)\b", re.I)
TRANSLATED = re.compile(r"\b(tradu|tradott|trad\.)", re.I)


# Reading SBN ----------------------------------------------------------------------


class Sbn:
    """One request a second; gives up when the service stays down."""

    def __init__(self, tries: int = 5):
        self.tries = tries
        self.next = 0.0
        self.requests = 0

    def __call__(self, path: str) -> dict:
        for attempt in itertools.count(1):
            time.sleep(max(0.0, self.next - time.monotonic()))
            self.next = time.monotonic() + INTERVAL
            self.requests += 1
            try:
                request = urllib.request.Request(BASE + path, headers={"User-Agent": "libresca-catalog-seed"})
                with urllib.request.urlopen(request, timeout=30) as response:
                    return json.load(response)
            except (OSError, ValueError):
                if attempt >= self.tries:
                    raise
                time.sleep(5 * 2**attempt)
        raise AssertionError("unreachable")


def search_path(title: str, author: str) -> str | None:
    words = build.match_key(f"{main_title(title)} {surname(author)}")
    return f"search.json?any={urllib.parse.quote(words)}" if words else None


def main_title(title: str) -> str:
    """Without the subtitle, which catalogues write in many ways."""
    return re.split(r"\s*:\s|\s+\(|,\s+(?:o|ovvero|ossia)\b", title)[0] or title


def surname(name: str) -> str:
    return build.match_key(build.sort_name(name).split(",")[0])


def heading_surname(heading: object) -> str:
    return build.match_key(str(heading or "").split("<")[0].split(",")[0])


def is_surname(heading: str, name: str) -> bool:
    """Whether a heading's surname, "Tomasi di Lampedusa", is the one of "Giuseppe Tomasi di Lampedusa"."""
    words = build.match_key(re.sub(r",? (jr|sr)\b\.?", "", name, flags=re.I)).split()
    return bool(words) and words[-1] in heading.split() and set(heading.split()) <= set(words)


# Choosing -------------------------------------------------------------------------


def brief_row(record: dict) -> dict | None:
    """A printed text with an Italian ISBN, or None."""
    title, _, responsibility = str(record.get("titolo") or "").partition(" / ")
    code = build.isbn13({"isbn_13": [record.get("isbn")], "isbn_10": [record.get("isbn")]})
    if (
        not str(record.get("tipo") or "").lower().startswith("testo")
        or not record.get("codiceIdentificativo")
        or not code
        or not code.startswith(build.ITALIAN_PREFIXES)
        or " ; " in title  # several books in one
        or re.match(r"\[?\d+\]?\s*:", title)  # a volume of a set
        or NOT_THE_BOOK.search(title)
        or ADAPTED.search(f"{responsibility} {record.get('pubblicazione')}")
    ):
        return None
    main, _, subtitle = title.partition(" : ")
    publication = str(record.get("pubblicazione") or "")
    return {
        "bid": record["codiceIdentificativo"],
        "title": build.book_title(main),
        "subtitle": build.match_key(subtitle),
        "isbn13": code,
        "surname": heading_surname(record.get("autorePrincipale")),
        "translated": bool(TRANSLATED.search(responsibility)),
        "published_year": build.year(publication),
    }


def candidates(answer: dict, titles: list[str], author_names: list[str]) -> list[dict]:
    """The records that are this book, best first: same author, and the same title or a translation of it.

    A translation with another title is believed when SBN found it through a telling original
    title, and names its translator: one word such as "Dune" is also in other books' titles.
    """
    known = {build.match_key(main_title(title)) for title in titles} - {""}
    rows = [row for row in map(brief_row, answer.get("briefRecords") or []) if row and any(is_surname(row["surname"], name) for name in author_names)]

    same = [row for row in rows if build.match_key(main_title(row["title"])) in known or row["subtitle"] in known]
    if not any(row["translated"] for row in same):
        # With the original title and no translator it may be the English text, printed in Italy for schools.
        telling = any(sum(len(word) >= 4 for word in title.split()) >= 2 for title in known)
        same = [row for row in rows if telling and row["translated"]] or same
    if not same:
        return []
    # Of several titles, the one printed most often; of its editions, the latest.
    printed = Counter(build.match_key(row["title"]) for row in same)
    usual = max(printed, key=lambda title: (printed[title], title in known))
    same = [row for row in same if build.match_key(row["title"]) == usual]
    same.sort(key=lambda row: (row["translated"], row["published_year"] or 0), reverse=True)
    return list({row["isbn13"]: row for row in reversed(same)}.values())[::-1]


def edition_from(full: dict, row: dict) -> dict | None:
    """The edition as the catalog keeps it. Italian publishers print foreign texts too: SBN says which."""
    if str(full.get("linguaPubblicazione") or "").strip().lower() != "italiano":
        return None
    first = str(full.get("pubblicazione") or "").split(" ; ")[0]
    publisher = re.sub(r",?\s*(stampa\s*)?\[?c?\.?\s*\d{4}\]?.*$", "", first.partition(" : ")[2]).split(" : ")[0]
    publisher = build.clean(publisher).strip(" ,.[]©\\")
    pages = re.search(r"(\d+)\s*p\b", str(full.get("descrizioneFisica") or ""))
    edition = {
        "bid": row["bid"],
        "title": row["title"],
        "isbn13": row["isbn13"],
        "publisher": publisher if 0 < len(publisher) <= 200 else None,
        "published_year": row["published_year"],
        "page_count": int(pages[1]) if pages and 0 < int(pages[1]) <= 100_000 else None,
    }
    return {key: value for key, value in edition.items() if value is not None}


def italian_editions(titles: list[str], author: str, author_names: list[str], ask: Callable[[str], dict]) -> list[dict]:
    path = search_path(titles[0], author)
    if not path or not titles[0]:
        return []
    rows: list[dict] = []
    for page in range(MAX_PAGES):
        answer = ask(f"{path}&start={page * PAGE}" if page else path)
        rows = candidates(answer, titles, author_names) or rows
        # A classic has hundreds of records, and the first ones may all be foreign.
        if any(row["translated"] for row in rows) or (answer.get("numFound") or 0) <= (page + 1) * PAGE:
            break
    found: list[dict] = []
    for row in rows[: MAX_EDITIONS + 1]:
        edition = edition_from(ask(f"full.json?bid={urllib.parse.quote(row['bid'])}"), row)
        if edition:
            found.append(edition)
        if len(found) == MAX_EDITIONS:
            break
    return found


def italian_book(book: dict, ask: Callable[[str], dict]) -> dict | None:
    """A book Wikidata names, with its editions; None when SBN has none."""
    names = [person["name"] for person in book["authors"]]
    editions = italian_editions([book["title"]], names[0], names, ask) if names else []
    return {**book, "editions": editions} if editions else None


# The database ---------------------------------------------------------------------


def main() -> None:
    sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "ml"))
    from micelio.job import connect

    parser = argparse.ArgumentParser(description="Adds the Italian editions and books the starter catalog lacks")
    parser.add_argument("--by", choices=("original", "title", "author"), default="original", help="what to look for")
    parser.add_argument("--works", type=int, default=5000, help="how many works to ask about, best known first")
    parser.add_argument("--minutes", type=int, default=270, help="stop after this long")
    parser.add_argument("--max-db-mb", type=int, default=250, help="stop when the whole database is this big")
    args = parser.parse_args()
    url = os.environ.get("SUPABASE_DB_URL")
    if not url:
        sys.exit("SUPABASE_DB_URL is not set")

    started = time.monotonic()
    ask = Sbn()
    totals: Counter = Counter()
    asked = 0

    def query(sql: str, **values):
        # Hours pass between the first and the last: a new connection each time never goes stale.
        connection = connect(url)
        try:
            return connection.run(sql, **values)
        finally:
            connection.close()

    def size_mb() -> float:
        return query("select pg_database_size(current_database())")[0][0] / 1024 / 1024

    if args.by == "author":
        works = []
        # A few at a time: all together they run into the database's statement timeout.
        for books in itertools.batched(wikidata.books_by_italian_authors(), 50):
            works += [row[0] for row in query("select private.missing_works(cast(:e as jsonb))", e=json.dumps(books))]
        works = works[: args.works]
    elif args.by == "title":
        titles = json.dumps(wikidata.italian_titles())
        works = query("select * from private.works_with_italian_title(cast(:e as jsonb), :n)", e=titles, n=args.works)
    else:
        works = query("select * from private.works_without_italian_edition(:n)", n=args.works)
    print(f"{len(works):,} works to ask about", flush=True)

    def summary() -> str:
        return ", ".join(f"{key} {count:,}" for key, count in totals.items())

    for number, batch in enumerate(itertools.batched(works, BATCH), 1):
        if time.monotonic() - started > args.minutes * 60 or size_mb() >= args.max_db_mb:
            break
        if args.by == "author":
            found = [entry for book in batch if (entry := italian_book(book, ask))]
            outcome = query("select private.seed_italian_works(cast(:e as jsonb))", e=json.dumps(found))
        else:
            entries = [
                {"work": str(work), "by_title": args.by == "title", "editions": italian_editions(titles, author, names, ask)}
                for work, titles, author, names in batch
            ]
            outcome = query("select private.add_italian_editions(cast(:e as jsonb))", e=json.dumps(entries))
        totals.update(outcome[0][0])
        asked += len(batch)
        if number % 10 == 0:
            print(f"  {asked:,} works asked: {summary()}", flush=True)
    print(
        f"{asked:,} works asked: {summary()}; {ask.requests:,} requests in {(time.monotonic() - started) / 60:.0f} "
        f"minutes, database {size_mb():.0f} MB"
    )


if __name__ == "__main__":
    main()
