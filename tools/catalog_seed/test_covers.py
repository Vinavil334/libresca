"""Every book here is invented."""

import unittest
import unittest.mock
import urllib.error

import covers

HASH = "d4ae0d6d0ddf6fffe8bde8bba9d8a7d2ff2c362b"


def entity(isbn: str, image: str | None) -> dict:
    return {"claims": {"wdt:P212": [isbn]}, "image": {"url": image} if image else {}}


class Reading(unittest.TestCase):
    def test_inventaire(self):
        answer = {
            "entities": {
                "a": entity("978-88-06-21935-2", f"/img/entities/{HASH}"),
                "b": entity("978-88-06-03132-9", None),
                "c": entity("978-0-306-40615-7", "https://example.org/cover.jpg"),
            }
        }
        self.assertEqual(covers.inventaire_covers(answer), {"9788806219352": HASH})

    def test_hardcover(self):
        def edition(isbn: str, url: str | None) -> dict:
            return {"isbn_13": isbn, "image": {"url": url} if url else None}

        answer = {
            "data": {
                "editions": [
                    edition("1", "https://assets.hardcover.app/edition/12/ab-c.jpeg"),
                    edition("1", "https://assets.hardcover.app/edition/13/other.jpeg"),
                    edition("2", None),
                    edition("3", "https://example.org/cover.jpg"),
                    edition("4", "https://assets.hardcover.app/../x.jpg"),
                ]
            }
        }
        self.assertEqual(covers.hardcover_covers(answer), {"1": "edition/12/ab-c.jpeg"})
        with self.assertRaises(ValueError):
            covers.hardcover_covers({"errors": [{"message": "no"}]})

    def test_the_token_with_or_without_its_prefix(self):
        for token in ("abc", "Bearer abc\n"):
            self.assertEqual(covers.request_for("hardcover", ["1"], token).get_header("Authorization"), "Bearer abc")


class Asking(unittest.TestCase):
    def test_batches_at_the_pace_of_the_source(self):
        isbns = [str(number) for number in range(120)]
        asked, saved = [], []

        def ask(batch):
            asked.append(len(batch))
            return {"entities": {"a": entity(batch[0], f"/img/entities/{HASH}"), "z": entity("not asked", f"/img/entities/{HASH}")}}

        def save(found):
            saved.append(found)
            return len(found)

        with unittest.mock.patch("covers.time.sleep") as sleep:
            self.assertEqual(covers.find_covers("inventaire", isbns, ask, save), (3, 3))
        self.assertEqual(asked, [50, 50, 20])
        self.assertEqual(saved, [{"0": HASH}, {"50": HASH}, {"100": HASH}])
        self.assertEqual([call.args[0] for call in sleep.call_args_list], [10.0, 10.0])

    def test_an_isbn_the_source_refuses_does_not_lose_the_others(self):
        def ask(batch):
            if "bad" in batch:
                raise urllib.error.HTTPError("", 400, "Bad Request", None, None)
            return {"entities": {isbn: entity(isbn, f"/img/entities/{HASH}") for isbn in batch}}

        with unittest.mock.patch("covers.time.sleep"):
            self.assertEqual(covers.find_covers("inventaire", ["1", "2", "bad", "3", "4"], ask, len), (4, 4))


if __name__ == "__main__":
    unittest.main()
