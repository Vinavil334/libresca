import {
  type OwnWorkState,
  type TanaBook,
  type TanaCopyRow,
  type TanaReadingRow,
  type TanaShelfRow,
  type TanaWishRow,
  type TanaWork,
  buildTana,
  editionsWithoutCover,
  ownStatesByWork,
} from '@libresca/domain';

import type { LibrescaClient } from './client';

/** PostgREST returns at most this many rows per request (`max_rows` in supabase/config.toml). */
const pageSize = 1000;

const workFields =
  'id, title, work_authors(position, author:authors(name, sort_name)), editions(id, cover_source, cover_id, cover_path)';
const workColumns = `work:works!inner(${workFields})`;

export interface WorkRow {
  id: string;
  title: string;
  work_authors: { position: number; author: { name: string; sort_name: string | null } | null }[];
  editions: TanaWork['editions'];
}

export function toWork(row: WorkRow): TanaWork {
  return {
    id: row.id,
    title: row.title,
    authors: [...row.work_authors]
      .sort((a, b) => a.position - b.position)
      .flatMap((link) => (link.author ? [link.author] : [])),
    editions: row.editions,
  };
}

/** Reads every page of a query, so a library larger than one page is never cut short. */
export async function readAll<T>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
): Promise<T[] | null> {
  const rows: T[] = [];
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await page(from, from + pageSize - 1);
    if (error || !data) return null;
    rows.push(...data);
    if (data.length < pageSize) return rows;
  }
}

/** The rows behind the caller's Tana. RLS returns only the caller's rows; `null` when a query fails. */
async function readOwnTanaRows(client: LibrescaClient): Promise<{
  copies: TanaCopyRow[];
  readings: TanaReadingRow[];
  shelfItems: TanaShelfRow[];
  wishes: TanaWishRow[];
} | null> {
  const [copies, readings, shelfItems, wishes] = await Promise.all([
    readAll((from, to) =>
      client
        .from('copies')
        .select(`is_lendable, created_at, edition:editions!inner(id, ${workColumns})`)
        .order('id')
        .range(from, to),
    ),
    readAll((from, to) =>
      client
        .from('readings')
        .select(`status, started_on, finished_on, rating_quarter, edition_id, created_at, ${workColumns}`)
        .order('id')
        .range(from, to),
    ),
    readAll((from, to) =>
      client
        .from('shelf_items')
        .select(`shelf_id, created_at, ${workColumns}`)
        .order('shelf_id')
        .order('work_id')
        .range(from, to),
    ),
    readAll((from, to) => client.from('wishes').select(`created_at, ${workColumns}`).order('id').range(from, to)),
  ]);
  if (!copies || !readings || !shelfItems || !wishes) return null;

  return {
    copies: copies.map(({ edition, ...copy }) => ({ ...copy, edition_id: edition.id, work: toWork(edition.work) })),
    readings: readings.map(({ work, ...reading }) => ({ ...reading, work: toWork(work) })),
    shelfItems: shelfItems.map(({ work, ...item }) => ({ ...item, work: toWork(work) })),
    wishes: wishes.map(({ work, ...wish }) => ({ ...wish, work: toWork(work) })),
  };
}

/**
 * The caller's Tana: one book per work they own, read, want to read, keep on a shelf or wish for.
 * `null` when a query fails, so the page can tell an error from an empty Tana.
 */
export async function listOwnTana(client: LibrescaClient): Promise<TanaBook[] | null> {
  const rows = await readOwnTanaRows(client);
  return rows && buildTana(rows.copies, rows.readings, rows.shelfItems, rows.wishes);
}

/** The editions of the caller's books shown without a cover, sorted by id (`editionsWithoutCover`). */
export async function listOwnEditionsWithoutCover(client: LibrescaClient): Promise<string[] | null> {
  const rows = await readOwnTanaRows(client);
  return rows && editionsWithoutCover(rows.copies, rows.readings, rows.shelfItems);
}

/** Works by id with what the Tana shows of them, read in chunks so the URL stays short. `null` on failure. */
export async function readTanaWorks(
  client: LibrescaClient,
  ids: readonly string[],
): Promise<Map<string, TanaWork> | null> {
  const unique = [...new Set(ids)];
  const works = new Map<string, TanaWork>();
  for (let start = 0; start < unique.length; start += 150) {
    const { data, error } = await client
      .from('works')
      .select(workFields)
      .in('id', unique.slice(start, start + 150));
    if (error || !data) return null;
    for (const row of data as WorkRow[]) works.set(row.id, toWork(row));
  }
  return works;
}

/** Which of these works the caller owns or has a reading of; empty when the query fails. */
export async function listOwnWorkStates(
  client: LibrescaClient,
  workIds: string[],
): Promise<Record<string, OwnWorkState>> {
  if (workIds.length === 0) return {};
  const [copies, readings] = await Promise.all([
    client.from('copies').select('edition:editions!inner(work_id)').in('edition.work_id', workIds),
    client.from('readings').select('work_id, status, started_on, finished_on, created_at').in('work_id', workIds),
  ]);
  if (copies.error || readings.error) return {};
  return ownStatesByWork(
    copies.data.map((copy) => copy.edition.work_id),
    readings.data,
  );
}
