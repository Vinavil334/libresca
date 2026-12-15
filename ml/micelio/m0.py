"""Level M0: social recommendations without ML.

A port of `socialRecommendations` in packages/domain/src/micelio.ts. The two must give
the same lists: tests/test_m0.py runs the shared fixtures of
packages/domain/src/micelio.fixtures.json against this file, the TypeScript tests run
them against theirs. Change both together, then regenerate the fixtures.
"""

from __future__ import annotations

import math
from collections.abc import Iterable, Mapping, Sequence
from dataclasses import dataclass, field

MODEL_VERSION = "m0-social-1"

PRIOR_MEAN = 14
MEAN_PRIOR = 5
READER_PRIOR = 5
AFFINITY_PRIOR = 3
BOOK_PRIOR = 1
LOVED_FROM = 14
SIMILAR_FROM = 0.3
AVAILABLE_BONUS = 0.5
PANTRY_BONUS = 0.5
DONE_STATUSES = frozenset({"read", "reading", "abandoned"})


@dataclass(frozen=True)
class Reading:
    user_id: str
    work_id: str
    status: str
    rating_quarter: float | None


@dataclass(frozen=True)
class Copy:
    owner_id: str
    work_id: str
    is_lendable: bool
    on_loan: bool


@dataclass
class Recommendation:
    work_id: str
    score: float
    reasons: list[dict] = field(default_factory=list)


def _ratings_by_person(readings: Iterable[Reading]) -> dict[str, dict[str, float]]:
    sums: dict[str, dict[str, list[float]]] = {}
    for r in readings:
        if r.rating_quarter is None:
            continue
        works = sums.setdefault(r.user_id, {})
        total = works.setdefault(r.work_id, [0.0, 0.0])
        total[0] += r.rating_quarter
        total[1] += 1
    return {person: {work: s / c for work, (s, c) in works.items()} for person, works in sums.items()}


def residual_ratings(readings: Sequence[Reading]) -> dict[str, dict[str, float]]:
    ratings = _ratings_by_person(readings)
    total = 0.0
    count = 0
    for works in ratings.values():
        for r in works.values():
            total += r
            count += 1
    mean = (total + PRIOR_MEAN * MEAN_PRIOR) / (count + MEAN_PRIOR)
    residuals: dict[str, dict[str, float]] = {}
    for person, works in ratings.items():
        bias = 0.0
        for r in works.values():
            bias += r - mean
        bias /= len(works) + READER_PRIOR
        residuals[person] = {work: r - mean - bias for work, r in works.items()}
    return residuals


def taste_affinity(a: Mapping[str, float], b: Mapping[str, float]) -> float:
    dot = norm_a = norm_b = 0.0
    common = 0
    for work, ea in a.items():
        eb = b.get(work)
        if eb is None:
            continue
        common += 1
        dot += ea * eb
        norm_a += ea * ea
        norm_b += eb * eb
    if common == 0 or norm_a == 0 or norm_b == 0:
        return 0.0
    return (dot / math.sqrt(norm_a * norm_b)) * (common / (common + AFFINITY_PRIOR))


def _js_round(value: float) -> float:
    """Math.round(value * 1000) / 1000, as in the TypeScript version."""
    return math.floor(value * 1000 + 0.5) / 1000


def social_recommendations(
    user_id: str,
    own_readings: Sequence[Reading],
    friend_readings: Sequence[Reading],
    friend_copies: Sequence[Copy],
    helping_friends: set[str] | frozenset[str],
    excluded_works: Iterable[str] = (),
    limit: int = 20,
) -> list[Recommendation]:
    friend_readings = [r for r in friend_readings if r.user_id != user_id and r.user_id in helping_friends]
    own = [Reading(user_id, r.work_id, r.status, r.rating_quarter) for r in own_readings]
    residuals = residual_ratings([*own, *friend_readings])
    own_residuals = residuals.get(user_id, {})
    ratings = _ratings_by_person(friend_readings)

    excluded = set(excluded_works)
    own_status: dict[str, set[str]] = {}
    for r in own:
        own_status.setdefault(r.work_id, set()).add(r.status)

    affinity = {p: taste_affinity(own_residuals, w) for p, w in residuals.items() if p != user_id}

    lenders: dict[str, list[str]] = {}
    for c in friend_copies:
        if not c.is_lendable or c.on_loan or c.owner_id not in helping_friends or c.owner_id == user_id:
            continue
        lenders.setdefault(c.work_id, []).append(c.owner_id)

    by_work: dict[str, list[tuple[str, float, float]]] = {}
    for friend, works in ratings.items():
        for work, rating in works.items():
            residual = residuals.get(friend, {}).get(work, 0.0)
            by_work.setdefault(work, []).append((friend, residual, rating))

    def weight(friend: str) -> float:
        return 1 + affinity.get(friend, 0.0)

    recommendations: list[Recommendation] = []
    for work, raters in by_work.items():
        if work in excluded or own_status.get(work, set()) & DONE_STATUSES:
            continue
        lovers = [r for r in raters if r[2] >= LOVED_FROM and r[1] > 0]
        lovers.sort(key=lambda r: (-(weight(r[0]) * r[1]), -r[2], r[0]))
        if not lovers:
            continue
        best = lovers[0]

        total_weight = 0.0
        for r in raters:
            total_weight += weight(r[0])
        weighted = 0.0
        for r in raters:
            weighted += weight(r[0]) * r[1]
        predicted = weighted / (total_weight + BOOK_PRIOR)
        work_lenders = lenders.get(work, [])
        in_pantry = "want" in own_status.get(work, set())
        score = predicted + (AVAILABLE_BONUS if work_lenders else 0) + (PANTRY_BONUS if in_pantry else 0)

        reasons: list[dict] = [
            {
                "type": "friend_loved",
                "friend_id": best[0],
                "rating_quarter": best[2],
                "similar_taste": affinity.get(best[0], 0.0) >= SIMILAR_FROM,
            }
        ]
        if len(lovers) > 1:
            reasons.append({"type": "friends_loved", "count": len(lovers) - 1})
        lender = best[0] if best[0] in work_lenders else (sorted(work_lenders)[0] if work_lenders else None)
        if lender:
            reasons.append({"type": "available_from", "friend_id": lender})
        if in_pantry and len(reasons) < 3:
            reasons.append({"type": "in_pantry"})
        recommendations.append(Recommendation(work, _js_round(score), reasons[:3]))

    recommendations.sort(key=lambda r: (-r.score, r.work_id))
    return recommendations[:limit]
