"""Finds covers for the books of the catalog that have none (F1.18, ADR-0012).

    cd ml && SUPABASE_DB_URL=postgresql://… uv run python ../tools/catalog_seed/covers.py --source inventaire

`--source inventaire` asks Inventaire, an open database of books, fifty ISBNs every ten
seconds (the pace of its robots.txt). `--source hardcover` asks Hardcover, whose rules let a
personal project use its data and link its images; it needs HARDCOVER_API_TOKEN.

The books people have come first, then the Italian editions, best known first. Only the
reference to the image is saved, after each request. `--check` saves nothing and only counts.
Google Books is not here on purpose: its terms forbid building databases (ADR-0008).

The log is public: counts only.
"""

from __future__ import annotations

import argparse
import itertools
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from collections.abc import Callable, Iterator
from pathlib import Path

USER_AGENT = "libresca-catalog-seed"
HARDCOVER_IMAGES = "https://assets.hardcover.app/"
HARDCOVER_QUERY = "query ($isbns: [String!]) { editions(where: {isbn_13: {_in: $isbns}}) { isbn_13 image { url } } }"
# Source: ISBNs in a request, seconds between two requests.
PACE = {"inventaire": (50, 10.0), "hardcover": (100, 1.5)}


def inventaire_covers(answer: dict) -> dict[str, str]:
    """ISBN to image hash, from an answer of `by-uris`."""
    covers = {}
    for entity in answer.get("entities", {}).values():
        image = re.fullmatch(r"/img/entities/([0-9a-f]{40})", (entity.get("image") or {}).get("url") or "")
        if image:
            for isbn in entity.get("claims", {}).get("wdt:P212", []):
                covers[isbn.replace("-", "")] = image[1]
    return covers


def hardcover_covers(answer: dict) -> dict[str, str]:
    """ISBN to image path, from an answer to HARDCOVER_QUERY."""
    if answer.get("errors"):
        raise ValueError("Hardcover refused the query")
    covers = {}
    for edition in answer["data"]["editions"]:
        url = (edition.get("image") or {}).get("url") or ""
        path = url.removeprefix(HARDCOVER_IMAGES)
        # Covers Hardcover itself links from somewhere else are not its own to offer.
        if path != url and len(path) <= 100 and re.fullmatch(r"[\w-]+(/[\w-]+)*\.[A-Za-z]{3,4}", path, re.A):
            covers.setdefault(edition["isbn_13"], path)
    return covers


def request_for(source: str, isbns: list[str], token: str = "") -> urllib.request.Request:
    if source == "inventaire":
        uris = urllib.parse.quote("|".join(f"isbn:{isbn}" for isbn in isbns))
        url = f"https://inventaire.io/api/entities/by-uris?uris={uris}"
        return urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    return urllib.request.Request(
        "https://api.hardcover.app/v1/graphql",
        data=json.dumps({"query": HARDCOVER_QUERY, "variables": {"isbns": isbns}}).encode(),
        headers={
            "User-Agent": USER_AGENT,
            "Content-Type": "application/json",
            # The site shows the token with "Bearer " in front.
            "Authorization": f"Bearer {token.strip().removeprefix('Bearer ')}",
        },
    )


def fetch(request: urllib.request.Request, tries: int = 4) -> dict:
    for attempt in itertools.count(1):
        try:
            with urllib.request.urlopen(request, timeout=60) as response:
                return json.load(response)
        except (OSError, ValueError) as error:
            # A refused token or question does not get better by asking again.
            if attempt >= tries or getattr(error, "code", None) in (400, 401, 403):
                raise
            time.sleep(10 * 2**attempt)
    raise AssertionError("unreachable")


def ask_all(isbns: list[str], ask: Callable[[list[str]], dict], interval: float) -> Iterator[dict]:
    """The answers for a batch. One ISBN a source calls invalid makes it refuse them all: halves find it."""
    try:
        yield ask(isbns)
    except urllib.error.HTTPError as error:
        if error.code != 400:
            raise
        if len(isbns) == 1:
            return
        for half in (isbns[: len(isbns) // 2], isbns[len(isbns) // 2 :]):
            time.sleep(interval)
            yield from ask_all(half, ask, interval)


def find_covers(source: str, isbns: list[str], ask: Callable[[list[str]], dict], save: Callable[[dict[str, str]], int]) -> tuple[int, int]:
    """Asks for every ISBN, a batch at a time. Returns how many have a cover and how many were saved."""
    read = inventaire_covers if source == "inventaire" else hardcover_covers
    size, interval = PACE[source]
    found = saved = 0
    for start in range(0, len(isbns), size):
        if start:
            time.sleep(interval)
        batch = isbns[start : start + size]
        answers = [read(answer) for answer in ask_all(batch, ask, interval)]
        covers = {isbn: cover for answer in answers for isbn, cover in answer.items() if isbn in batch}
        found += len(covers)
        saved += save(covers) if covers else 0
        if start // size % 20 == 19:
            print(f"  {start + len(batch):,} asked, {found:,} with a cover", flush=True)
    return found, saved


def main() -> None:
    sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "ml"))
    from micelio.job import connect

    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--source", choices=sorted(PACE), required=True)
    parser.add_argument("--isbns", type=int, default=30000, help="how many books to ask about")
    parser.add_argument("--skip", type=int, default=0, help="leave out the first ones, after a run that stopped")
    parser.add_argument("--check", action="store_true", help="count the covers without saving them")
    args = parser.parse_args()
    url = os.environ.get("SUPABASE_DB_URL")
    if not url:
        sys.exit("SUPABASE_DB_URL is not set")
    token = os.environ.get("HARDCOVER_API_TOKEN", "")
    if args.source == "hardcover" and not token:
        sys.exit("HARDCOVER_API_TOKEN is not set")

    def query(sql: str, **values):
        # A new connection each time never goes stale between two requests.
        connection = connect(url)
        try:
            return connection.run(sql, **values)
        finally:
            connection.close()

    def save(covers: dict[str, str]) -> int:
        if args.check:
            return 0
        entries = json.dumps([{"isbn13": isbn, "cover_id": cover} for isbn, cover in covers.items()])
        sql = "select private.fill_covers(cast(:source as public.cover_source), cast(:entries as jsonb))"
        return query(sql, source=args.source, entries=entries)[0][0]

    isbns = [row[0] for row in query("select * from private.isbns_without_cover(:n)", n=args.skip + args.isbns)][args.skip :]
    print(f"{len(isbns):,} books without a cover to ask {args.source} about", flush=True)
    found, saved = find_covers(args.source, isbns, lambda batch: fetch(request_for(args.source, batch, token)), save)
    line = f"{args.source}: {len(isbns):,} asked, {found:,} with a cover, {saved:,} saved"
    print(line)
    if summary := os.environ.get("GITHUB_STEP_SUMMARY"):
        with open(summary, "a", encoding="utf8") as file:
            file.write(line + "\n")


if __name__ == "__main__":
    main()
