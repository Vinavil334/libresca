"""What the starter catalog asks Wikidata (F1.16, ADR-0010): two queries a run, CC0 data."""

from __future__ import annotations

import json
import re
import time
import urllib.parse
import urllib.request

import build

ENDPOINT = "https://query.wikidata.org/sparql"

# The Italian names of the works linked to Open Library.
TITLES = """
SELECT ?ol ?title WHERE {
  ?work wdt:P648 ?ol . FILTER(STRENDS(?ol, "W"))
  ?work rdfs:label ?title . FILTER(LANG(?title) = "it")
}"""

# The works of Italian citizens with a page on the Italian Wikipedia: known enough to be looked for.
BOOKS = """
SELECT ?work (SAMPLE(?label) AS ?title) (GROUP_CONCAT(DISTINCT ?name; separator="|") AS ?authors)
  (SAMPLE(?id) AS ?ol) (SAMPLE(?links) AS ?pages) WHERE {
  ?person wdt:P27 wd:Q38 .
  ?work wdt:P50 ?person, ?writer ; wikibase:sitelinks ?links .
  ?page schema:about ?work ; schema:isPartOf <https://it.wikipedia.org/> .
  ?work rdfs:label ?label . FILTER(LANG(?label) = "it")
  ?writer rdfs:label ?name . FILTER(LANG(?name) = "it")
  OPTIONAL { ?work wdt:P648 ?id . FILTER(STRENDS(?id, "W")) }
} GROUP BY ?work"""


def select(query: str, tries: int = 5) -> list[dict[str, str]]:
    body = urllib.parse.urlencode({"query": query, "format": "json"}).encode()
    headers = {"User-Agent": "libresca-catalog-seed/0.1 (https://github.com/Vinavil334/libresca)"}
    for attempt in range(1, tries + 1):
        try:
            with urllib.request.urlopen(urllib.request.Request(ENDPOINT, data=body, headers=headers), timeout=90) as response:
                rows = json.load(response)["results"]["bindings"]
            return [{key: cell["value"] for key, cell in row.items()} for row in rows]
        except (OSError, ValueError):  # busy, or cut off half way
            if attempt == tries:
                raise
            time.sleep(30 * attempt)
    raise AssertionError("unreachable")


def label(value: str) -> str:
    """Without what tells a page from another: "Alice (romanzo)"."""
    return build.clean(re.sub(r"\s+\([^)]*\)$", "", value))


def italian_titles() -> list[dict]:
    return [{"ol": row["ol"], "title": label(row["title"])} for row in select(TITLES)]


def books_by_italian_authors() -> list[dict]:
    """Best known first: by how many Wikipedias have a page on the book."""
    books = []
    for row in select(BOOKS):
        names = [build.clean(name) for name in row["authors"].split("|")]
        book = {
            "title": label(row["title"]),
            "authors": [{"name": name, "sort_name": build.sort_name(name)} for name in names if name],
            "popularity": max(1, int(row["pages"])),
        }
        books.append({**book, "ol": row["ol"]} if "ol" in row else book)
    return sorted(books, key=lambda book: (-book["popularity"], book["title"]))
