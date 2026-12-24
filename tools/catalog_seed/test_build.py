"""python3 -m unittest discover tools/catalog_seed. Every book and person here is invented."""

import gzip
import json
import unittest
from collections import Counter

import build

IT_1, IT_2, EN_1, EN_2 = "9788800000017", "9788800000024", "9780000000019", "9780000000026"


def isbn(body: str) -> str:
    return body[:12] + build.check_digit(body[:12])


def line(kind: str, key: str, body: dict) -> bytes:
    return f"/type/{kind}\t/{kind}s/{key}\t1\t2026-01-01\t".encode() + json.dumps({"key": f"/{kind}s/{key}", **body}).encode()


def edition(key: str, work: str, title: str, code: str, lang: str, **more) -> bytes:
    body = {"title": title, "isbn_13": [isbn(code)], "languages": [{"key": f"/languages/{lang}"}], **more}
    return line("book", key, {**body, "works": [{"key": f"/works/{work}"}]})


class Reading(unittest.TestCase):
    def test_lines_across_chunks_and_gzip_members(self):
        data = gzip.compress(b"one\ntw") + gzip.compress(b"o\nthree\n")
        chunks = [data[i : i + 7] for i in range(0, len(data), 7)]
        self.assertEqual(list(build.lines(chunks)), [b"one", b"two", b"three"])


class Cleaning(unittest.TestCase):
    def test_isbn(self):
        self.assertEqual(build.isbn13({"isbn_13": ["978-88-452-9261-3"]}), "9788845292613")
        self.assertEqual(build.isbn13({"isbn_10": ["0-306-40615-2"]}), "9780306406157")
        self.assertIsNone(build.isbn13({"isbn_13": ["9788845292614"], "isbn_10": ["0306406153"]}))

    def test_titles_and_names(self):
        for raw, printed in {
            "L' alchimista.": "L'alchimista",
            "The art of war =": "The art of war",
            "Zorfo (Italian Edition)": "Zorfo",
            "Aspettando...": "Aspettando...",
            "Il sig. Zorfo Jr.": "Il sig. Zorfo Jr.",
            "Dell' amore e dell'odio": "Dell'amore e dell'odio",
        }.items():
            self.assertEqual(build.book_title(raw), printed)
        self.assertEqual(build.book_title("bosco", "Il"), "Il bosco")
        for raw, written in {
            "Muskio, Ada.": "Ada Muskio",
            "Felce, Marta B.": "Marta B. Felce",
            "Luca Lykene (1961 -)": "Luca Lykene",
            "Luca Lykene, Jr.": "Luca Lykene, Jr.",
        }.items():
            self.assertEqual(build.author_name(raw), written)

    def test_descriptions(self):
        self.assertEqual(build.description({"value": "Funghi.\r\n\r\n----------\nAlso in: x"}), "Funghi.")
        self.assertIsNone(build.description("From Wikipedia, the free encyclopedia"))
        long = build.description("Un bosco intero. " * 200)
        self.assertLessEqual(len(long), build.MAX_DESCRIPTION + 6)
        self.assertTrue(long.endswith("intero. […]"))

    def test_authors(self):
        ada = build.author_row({"key": "/authors/OL1A", "name": "Ada  Muskio", "alternate_names": ["Muskio Ada", "A. Muskio"]})
        self.assertEqual(ada, {"ol": "OL1A", "name": "Ada Muskio", "sort_name": "Muskio, Ada", "alternate_names": ["A. Muskio"]})
        cyrillic = build.author_row({"key": "/authors/OL2A", "name": "Иван Грибов", "alternate_names": ["Ivan Gribov"]})
        self.assertEqual((cyrillic["name"], cyrillic["alternate_names"]), ("Ivan Gribov", ["Иван Грибов"]))
        self.assertEqual(build.sort_name("Luca della Tana"), "della Tana, Luca")


class Choosing(unittest.TestCase):
    def test_from_the_dumps_to_the_books(self):
        works, editions = build.count_popularity(
            [b"/works/OL1W\t/books/OL11M\tRead\t2026-01-01"] * 5 + [b"/works/OL2W\t\tRead\t2026-01-01"],
            [b"/works/OL3W\t\t5\t2026-01-01"] * 2,
        )
        self.assertEqual((works, editions), (Counter(OL1W=5, OL2W=1, OL3W=2), Counter(OL11M=5)))
        covers = {}
        found = build.collect_editions(
            [
                edition("OL11M", "OL1W", "The Mushroom Wood", EN_1, "eng", covers=[-1, 7], number_of_pages=200),
                edition("OL12M", "OL1W", "Il bosco dei funghi", IT_1, "ita", publishers=["Sottobosco"], covers=[-1, 9]),
                edition("OL13M", "OL1W", "Not really Italian", EN_2, "ita"),
                edition("OL14M", "OL1W", "Il bosco dei funghi", IT_1, "ita"),
                edition("OL15M", "OL1W", "Grybų miškas", "9786090000000", "lit", covers=[8], number_of_pages=300, publishers=["X"]),
                edition("OL21M", "OL2W", "La tana", IT_2, "ita", publish_date="marzo 2019"),
                edition("OL31M", "OL3W", "Little read", EN_2, "eng"),
                line("book", "OL41M", {"title": "No work"}),
            ],
            works, editions, 3, 1, covers,
        )  # fmt: skip
        self.assertEqual([row["ol"] for row in found["OL1W"]], ["OL12M", "OL11M"])
        self.assertEqual(found["OL2W"][0]["published_year"], 2019)
        self.assertNotIn("OL3W", found)
        self.assertEqual(covers, {isbn(IT_1): "9"})

        author = {"OL1A": {"ol": "OL1A", "name": "Ada Muskio", "sort_name": "Muskio, Ada", "alternate_names": []}}
        work = {"key": "/works/OL1W", "title": "The Mushroom Wood", "authors": [{"author": {"key": "/authors/OL1A"}}]}
        book = build.compose(work, found["OL1W"], author, 5)
        self.assertEqual(book["title"], "Il bosco dei funghi")
        self.assertNotIn("rank", book["editions"][0])
        self.assertIsNone(build.compose({**work, "authors": []}, found["OL1W"], author, 5))
        self.assertEqual(list(build.without_twins([book, {**book, "editions": []}])), [book])

    def test_italian_books_have_a_reserved_share(self):
        popularity = Counter(a=9, b=8, c=2, d=1)
        self.assertEqual(build.choose_works(popularity, {"c", "d"}, set("abcd"), 1, 1), ["a", "c"])


if __name__ == "__main__":
    unittest.main()
