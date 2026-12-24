"""Puts the starter catalog into the database (F1.14, ADR-0010), most popular works first.

Works go in batches through private.seed_catalog(), which skips what the catalog already
has: it can be interrupted and run again. Before each batch it looks at the size of the whole
database and stops at the budget, so that the free plan's 500 MB keep room for people's data.

    cd ml && SUPABASE_DB_URL=postgresql://… uv run python ../tools/catalog_seed/load.py ../catalog-seed.jsonl.gz

The log is public: counts and sizes only.
"""

from __future__ import annotations

import argparse
import gzip
import itertools
import os
import sys
import time
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "ml"))

from micelio.job import connect  # noqa: E402

BATCH = 250
COVERS_BATCH = 5000


def load(connection, lines, max_mb: int) -> tuple[Counter, bool]:
    """Loads until the lines or the budget run out. Returns the counts and whether all went in."""
    totals: Counter = Counter()
    for number in itertools.count(1):
        batch = list(itertools.islice(lines, BATCH))
        if not batch:
            return totals, True
        if size_mb(connection) >= max_mb:
            return totals, False
        rows = connection.run(
            "select private.seed_catalog(cast(:entries as jsonb))", entries="[" + ",".join(batch) + "]"
        )
        totals.update(rows[0][0])
        if number % 20 == 0:
            print(f"  {number * BATCH:,} works read, database {size_mb(connection):.0f} MB", flush=True)
    raise AssertionError("unreachable")


def load_covers(connection, lines) -> int:
    """Covers for the editions that have none, whoever added them."""
    filled = 0
    while batch := list(itertools.islice(lines, COVERS_BATCH)):
        rows = connection.run(
            "select private.fill_open_library_covers(cast(:entries as jsonb))", entries="[" + ",".join(batch) + "]"
        )
        filled += rows[0][0]
    return filled


def size_mb(connection) -> float:
    return connection.run("select pg_database_size(current_database())")[0][0] / 1024 / 1024


def main() -> None:
    parser = argparse.ArgumentParser(description="Loads the starter catalog")
    parser.add_argument("file", type=Path)
    parser.add_argument("--max-db-mb", type=int, default=250, help="stop when the whole database is this big")
    parser.add_argument("--covers", type=Path, help="covers of Italian editions, written by build.py")
    args = parser.parse_args()
    url = os.environ.get("SUPABASE_DB_URL")
    if not url:
        sys.exit("SUPABASE_DB_URL is not set")

    started = time.monotonic()
    connection = connect(url)
    try:
        before = size_mb(connection)
        with gzip.open(args.file, "rt", encoding="utf-8") as lines:
            totals, complete = load(connection, lines, args.max_db_mb)
        covers = 0
        if args.covers and args.covers.exists():
            with gzip.open(args.covers, "rt", encoding="utf-8") as lines:
                covers = load_covers(connection, lines)
        for table in ("works", "editions", "authors", "work_authors", "external_ids"):
            connection.run(f"analyze public.{table}")
        after = size_mb(connection)
    finally:
        connection.close()
    print(
        f"{totals['added']:,} works added, {totals['known']:,} already there, {totals['refused']:,} refused, {covers:,} covers filled "
        f"in {time.monotonic() - started:.0f}s; database from {before:.0f} to {after:.0f} MB"
        + ("" if complete else f": stopped at the budget of {args.max_db_mb} MB")
    )


if __name__ == "__main__":
    main()
