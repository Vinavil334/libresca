"""The Python port of M0 gives the same lists as the TypeScript one, on the shared fixtures."""

import json
from pathlib import Path

import pytest

from micelio.m0 import Copy, Reading, social_recommendations

FIXTURES = json.loads(
    (Path(__file__).resolve().parents[2] / "packages/domain/src/micelio.fixtures.json").read_text(encoding="utf-8")
)


@pytest.mark.parametrize("case", FIXTURES, ids=[c["name"] for c in FIXTURES])
def test_matches_the_typescript_version(case: dict) -> None:
    data = case["input"]
    result = social_recommendations(
        data["userId"],
        [Reading(data["userId"], r["work_id"], r["status"], r["rating_quarter"]) for r in data["ownReadings"]],
        [Reading(r["user_id"], r["work_id"], r["status"], r["rating_quarter"]) for r in data["friendReadings"]],
        [Copy(c["owner_id"], c["work_id"], c["is_lendable"], c["on_loan"]) for c in data["friendCopies"]],
        set(data["helpingFriends"]),
        data.get("excludedWorks", []),
        data.get("limit", 20),
    )
    assert [{"workId": r.work_id, "score": r.score, "reasons": r.reasons} for r in result] == case["expected"]


def test_needs_a_friend_who_loved_it() -> None:
    assert social_recommendations("me", [], [Reading("ada", "meh", "read", 10)], [], {"ada"}) == []
