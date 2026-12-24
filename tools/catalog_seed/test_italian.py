"""Every book and person here is invented."""

import unittest
import unittest.mock

import italian
import wikidata
from test_build import EN_1, IT_1, IT_2, isbn


def record(bid: str, title: str, code: str, publication: str = "Torino : Muffa, 2020", author: str = "Muskio, Ada <1950->") -> dict:
    return {
        "codiceIdentificativo": bid,
        "isbn": isbn(code),
        "titolo": title,
        "autorePrincipale": author,
        "pubblicazione": publication,
        "tipo": "Testo a stampa",
    }


def find(records: list[dict], title: str, languages: dict[str, str] | None = None) -> list[dict]:
    def ask(path: str) -> dict:
        if path.startswith("search"):
            return {"numFound": len(records), "briefRecords": records}
        bid = path.partition("bid=")[2]
        full = next(r for r in records if r["codiceIdentificativo"] == bid)
        return {**full, "linguaPubblicazione": (languages or {}).get(bid, "ITALIANO"), "descrizioneFisica": "301 p. ; 21 cm"}

    return italian.italian_editions([title], "Ada Muskio", ["Ada Muskio"], ask)


class Choosing(unittest.TestCase):
    def test_a_translation_with_its_own_title(self):
        found = find(
            [
                record("EN", "The mushroom wood / Ada Muskio", EN_1, "London : Spore, 2019"),
                record("IT", "L' amore dei funghi : romanzo / Ada Muskio ; traduzione di Pia Porcino", IT_1, "Milano : Micelio, stampa 2021"),
            ],
            "The Mushroom Wood",
        )
        self.assertEqual(
            found,
            [{"bid": "IT", "title": "L'amore dei funghi", "isbn13": isbn(IT_1), "publisher": "Micelio", "published_year": 2021, "page_count": 301}],
        )

    def test_one_word_is_not_enough_to_believe_another_title(self):
        other = record("IT", "Ritorno a Zorfo / Ada Muskio ; traduzione di Pia Porcino", IT_1)
        self.assertEqual(find([other], "Zorfo"), [])
        same = record("SAME", "Zorfo / Ada Muskio ; traduzione di Pia Porcino", IT_2)
        self.assertEqual([edition["bid"] for edition in find([other, same], "Zorfo: A Novel")], ["SAME"])

    def test_what_is_not_the_book(self):
        translated = "/ Ada Muskio ; traduzione di Pia Porcino"
        for title in (f"1: Zorfo {translated}", f"Zorfo ; Ritorno a Zorfo {translated}", f"Zorfo : il workbook {translated}"):
            self.assertEqual(find([record("IT", title, IT_1)], "Zorfo"), [], title)
        self.assertEqual(find([record("IT", f"Zorfo {translated}", IT_1, "Modena : Muffa Comics, 2020")], "Zorfo"), [])
        self.assertEqual(find([record("IT", f"Zorfo {translated}", IT_1, author="Porcino, Pia")], "Zorfo"), [])

    def test_a_foreign_text_printed_in_italy(self):
        self.assertEqual(find([record("IT", "Zorfo / Ada Muskio", IT_1)], "Zorfo", {"IT": "INGLESE"}), [])

    def test_the_latest_editions_first_and_each_isbn_once(self):
        title = "Zorfo / Ada Muskio ; traduzione di Pia Porcino"
        found = find(
            [
                record("OLD", title, IT_1, "Torino : Muffa, 2001"),
                record("NEW", title, IT_2, "Torino : Muffa, 2022"),
                record("REPRINT", title, IT_1, "Torino : Muffa, 2003"),
            ],
            "Zorfo",
        )
        self.assertEqual([(edition["isbn13"], edition["published_year"]) for edition in found], [(isbn(IT_2), 2022), (isbn(IT_1), 2003)])

    def test_a_long_alternative_title(self):
        found = find([record("IT", "Lo Zorfo, o La riconquista del fungo / Ada Muskio ; traduzione di Pia Porcino", IT_1)], "Lo Zorfo")
        self.assertEqual([edition["bid"] for edition in found], ["IT"])


    def test_surnames(self):
        for heading, name, same in (
            ("muskio", "Ada Muskio", True),
            ("muskio della tana", "Ada Muskio della Tana", True),
            ("muskio", "Ada Muskio Jr.", True),
            ("ada", "Ada Muskio", False),
            ("muskio porcino", "Ada Muskio", False),
            ("", "Ada Muskio", False),
        ):
            self.assertEqual(italian.is_surname(heading, name), same, (heading, name))


class Wikidata(unittest.TestCase):
    def test_books_by_italian_authors(self):
        rows = [
            {"title": "Zorfo (romanzo)", "authors": "Ada Muskio", "pages": "1"},
            {"title": "La tana", "authors": "Luca della Tana|Ada Muskio", "pages": "4", "ol": "OL1W"},
        ]
        with unittest.mock.patch.object(wikidata, "select", return_value=rows):
            tana, zorfo = wikidata.books_by_italian_authors()
        self.assertEqual((tana["title"], tana["ol"], tana["popularity"]), ("La tana", "OL1W", 4))
        self.assertEqual(tana["authors"][0], {"name": "Luca della Tana", "sort_name": "della Tana, Luca"})
        self.assertEqual((zorfo["title"], "ol" in zorfo), ("Zorfo", False))

    def test_a_book_sbn_does_not_have(self):
        book = {"title": "Zorfo", "authors": [{"name": "Ada Muskio", "sort_name": "Muskio, Ada"}], "popularity": 1}
        self.assertIsNone(italian.italian_book(book, lambda path: {"numFound": 0, "briefRecords": []}))


if __name__ == "__main__":
    unittest.main()
