"""The job keeps each person's private rows to their own list and skips people without friends."""

from micelio.job import build_candidates

PEOPLE = {"ada": True, "bruno": True, "carla": False, "dario": True}
FRIENDS = [("ada", "bruno"), ("ada", "carla")]


def lists(candidates: list[dict]) -> dict[str, list[str]]:
    out: dict[str, list[str]] = {}
    for c in candidates:
        out.setdefault(c["user_id"], []).append(c["work_id"])
    return out


def test_private_rows_of_a_friend_never_reach_another_list() -> None:
    readings = [
        ("bruno", "seta", "read", 20, False),  # Bruno keeps it to himself
        ("bruno", "stoner", "read", 19, True),
    ]
    copies = [("bruno", "stoner", True, False, False)]  # a private copy is not lendable to friends
    result = build_candidates(PEOPLE, FRIENDS, readings, copies, [])
    assert lists(result) == {"ada": ["stoner"]}
    assert result[0]["reasons"] == [
        {"type": "friend_loved", "friend_id": "bruno", "rating_quarter": 19, "similar_taste": False}
    ]


def test_own_private_rows_still_shape_the_own_list() -> None:
    readings = [
        ("ada", "stoner", "read", None, False),  # Ada read it, privately: no need to recommend it
        ("bruno", "stoner", "read", 19, True),
    ]
    assert build_candidates(PEOPLE, FRIENDS, readings, [], []) == []


def test_friends_who_do_not_help_and_exclusions() -> None:
    readings = [
        ("carla", "luna", "read", 20, True),  # Carla keeps her books out of friends' lists
        ("bruno", "spored", "read", 20, True),
        ("bruno", "seta", "read", 18, True),
    ]
    result = build_candidates(PEOPLE, FRIENDS, readings, [], [("ada", "spored")])
    # Carla is not friends with Bruno, so she gets nothing; Dario has no friends at all.
    assert lists(result) == {"ada": ["seta"]}
