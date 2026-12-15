"""The nightly job: reads the signals, computes M0 for every active account and replaces
its candidates in `reco_candidates`.

It connects as the `micelio_worker` role, which may only call the functions of the
`micelio` schema (supabase/migrations/20261215200000_micelio_worker.sql). The repo is
public and so are the job's logs: they carry counts only, never titles, names or IDs.

    MICELIO_DATABASE_URL=postgresql://… uv run python -m micelio.job [--dry-run] [--set-role micelio_worker]

`--set-role` is for the local stack, where the role has no login: connect as postgres and
act as the worker. `--dry-run` computes without writing.
"""

from __future__ import annotations

import argparse
import json
import os
import ssl
import sys
import time
from collections import defaultdict
from collections.abc import Iterable
from urllib.parse import parse_qs, unquote, urlparse

import pg8000.native

from .m0 import MODEL_VERSION, Copy, Reading, social_recommendations


def connect(url: str) -> pg8000.native.Connection:
    parsed = urlparse(url)
    query = parse_qs(parsed.query)
    sslmode = (query.get("sslmode") or ["require"])[0]
    context = None
    if sslmode != "disable":
        # Like libpq's sslmode=require: encrypted, without checking the certificate, since
        # the database's certificate is signed by Supabase's own authority.
        context = ssl.create_default_context()
        context.check_hostname = False
        context.verify_mode = ssl.CERT_NONE
    return pg8000.native.Connection(
        user=unquote(parsed.username or ""),
        password=unquote(parsed.password or ""),
        host=parsed.hostname or "localhost",
        port=parsed.port or 5432,
        database=(parsed.path or "/postgres").lstrip("/") or "postgres",
        ssl_context=context,
        timeout=60,
    )


def build_candidates(
    people: dict[str, bool],
    friendships: Iterable[tuple[str, str]],
    readings: Iterable[tuple[str, str, str, float | None, bool]],
    copies: Iterable[tuple[str, str, bool, bool, bool]],
    exclusions: Iterable[tuple[str, str]],
) -> list[dict]:
    """Every active account's M0 list. A person's private rows feed only their own list."""
    friends: dict[str, set[str]] = defaultdict(set)
    for low, high in friendships:
        friends[low].add(high)
        friends[high].add(low)
    own_readings: dict[str, list[Reading]] = defaultdict(list)
    shared_readings: dict[str, list[Reading]] = defaultdict(list)
    for user_id, work_id, status, rating, shared in readings:
        reading = Reading(user_id, work_id, status, rating)
        own_readings[user_id].append(reading)
        if shared:
            shared_readings[user_id].append(reading)
    shared_copies: dict[str, list[Copy]] = defaultdict(list)
    for owner_id, work_id, is_lendable, on_loan, shared in copies:
        if shared:
            shared_copies[owner_id].append(Copy(owner_id, work_id, is_lendable, on_loan))
    excluded: dict[str, set[str]] = defaultdict(set)
    for user_id, work_id in exclusions:
        excluded[user_id].add(work_id)

    candidates: list[dict] = []
    for user_id in sorted(people):
        circle = sorted(f for f in friends.get(user_id, ()) if f in people)
        if not circle:
            continue
        helping = {f for f in circle if people[f]}
        recommendations = social_recommendations(
            user_id,
            own_readings.get(user_id, []),
            [r for f in circle for r in shared_readings.get(f, [])],
            [c for f in circle for c in shared_copies.get(f, [])],
            helping,
            excluded.get(user_id, ()),
        )
        candidates.extend(
            {
                "user_id": user_id,
                "work_id": r.work_id,
                "score": r.score,
                "reasons": r.reasons,
                "sources": ["m0"],
            }
            for r in recommendations
        )
    return candidates


def run(connection: pg8000.native.Connection, dry_run: bool) -> tuple[int, int, int]:
    people = {str(row[0]): bool(row[1]) for row in connection.run("select id, helps_friends from micelio.people()")}
    friendships = [(str(a), str(b)) for a, b in connection.run("select user_low, user_high from micelio.friendships()")]
    readings = [
        (str(u), str(w), str(s), r, bool(sh))
        for u, w, s, r, sh in connection.run(
            "select user_id, work_id, status::text, rating_quarter, shared from micelio.readings()"
        )
    ]
    copies = [
        (str(o), str(w), bool(lend), bool(loan), bool(sh))
        for o, w, lend, loan, sh in connection.run(
            "select owner_id, work_id, is_lendable, on_loan, shared from micelio.copies()"
        )
    ]
    exclusions = [(str(u), str(w)) for u, w in connection.run("select user_id, work_id from micelio.exclusions()")]
    candidates = build_candidates(people, friendships, readings, copies, exclusions)
    written = 0
    if not dry_run:
        rows = connection.run(
            "select micelio.replace_candidates(:model, cast(:candidates as jsonb))",
            model=MODEL_VERSION,
            candidates=json.dumps(candidates),
        )
        written = int(rows[0][0])
    with_list = len({c["user_id"] for c in candidates})
    return len(people), with_list, written if not dry_run else len(candidates)


def main() -> None:
    parser = argparse.ArgumentParser(description="The Micelio's nightly job")
    parser.add_argument("--dry-run", action="store_true", help="compute without writing")
    parser.add_argument("--set-role", help="role to act as after connecting (local stack only)")
    args = parser.parse_args()

    url = os.environ.get("MICELIO_DATABASE_URL")
    if not url:
        sys.exit("MICELIO_DATABASE_URL is not set")
    started = time.monotonic()
    connection = connect(url)
    try:
        if args.set_role:
            connection.run(f"set role {pg8000.native.identifier(args.set_role)}")
        people, with_list, written = run(connection, args.dry_run)
    finally:
        connection.close()
    action = "computed" if args.dry_run else "written"
    # Counts only: the logs of a public repo must not name anyone or anything.
    print(
        f"Micelio {MODEL_VERSION}: {people} active accounts, {with_list} with a list, "
        f"{written} candidates {action} in {time.monotonic() - started:.1f}s"
    )


if __name__ == "__main__":
    main()
