import {
  type ExportEditionRow,
  type ExportFormat,
  type ExportWorkRow,
  buildLibraryExport,
  exportFileName,
  exportToCsv,
} from '@libresca/domain';

import type { LibrescaClient } from './client';
import { readAll } from './tana';

/** Ids per `in` filter: keeps the request URL well under the server limits. */
const idsPerRequest = 150;

function chunks<T>(items: T[]): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += idsPerRequest) out.push(items.slice(i, i + idsPerRequest));
  return out;
}

/** Runs one query per chunk of ids; `null` when any of them fails. */
async function readByIds<T>(
  ids: string[],
  query: (chunk: string[]) => PromiseLike<{ data: T[] | null; error: unknown }>,
): Promise<T[] | null> {
  const results = await Promise.all(chunks(ids).map(query));
  const rows: T[] = [];
  for (const { data, error } of results) {
    if (error || !data) return null;
    rows.push(...data);
  }
  return rows;
}

export interface ExportFile {
  name: string;
  contentType: string;
  body: string;
}

/**
 * Everything the account owns in Libresca (F1.9): profile, copies, readings, shelves and the
 * catalog rows they point to, `private` included. RLS returns only the caller's personal rows.
 * `null` when a query fails: a partial export would look complete.
 */
export async function exportOwnLibrary(
  client: LibrescaClient,
  userId: string,
  format: ExportFormat,
  now = new Date(),
): Promise<ExportFile | null> {
  const [profile, copies, readings, shelves, shelfItems] = await Promise.all([
    client.from('profiles').select('handle, display_name, locale').eq('id', userId).maybeSingle(),
    readAll((from, to) =>
      client
        .from('copies')
        .select('id, edition_id, is_lendable, acquired_on, visibility, notes, created_at, updated_at')
        .order('id')
        .range(from, to),
    ),
    readAll((from, to) =>
      client
        .from('readings')
        .select(
          'id, work_id, edition_id, status, started_on, finished_on, rating_quarter, review, visibility, created_at, updated_at',
        )
        .order('id')
        .range(from, to),
    ),
    readAll((from, to) =>
      client.from('shelves').select('id, name, visibility, position, created_at').order('id').range(from, to),
    ),
    readAll((from, to) =>
      client
        .from('shelf_items')
        .select('shelf_id, work_id, position, created_at')
        .order('shelf_id')
        .order('work_id')
        .range(from, to),
    ),
  ]);
  if (profile.error || !profile.data || !copies || !readings || !shelves || !shelfItems) return null;

  const editionIds = [
    ...new Set([...copies.map((c) => c.edition_id), ...readings.flatMap((r) => (r.edition_id ? [r.edition_id] : []))]),
  ];
  const editions = await readByIds(editionIds, (ids) =>
    client
      .from('editions')
      .select(
        'id, work_id, title, isbn13, language, publisher, published_year, format, page_count, contributors(name, role, position), external_ids(source, value)',
      )
      .in('id', ids),
  );
  if (!editions) return null;

  const workIds = [
    ...new Set([
      ...editions.map((e) => e.work_id),
      ...readings.map((r) => r.work_id),
      ...shelfItems.map((i) => i.work_id),
    ]),
  ];
  const works = await readByIds(workIds, (ids) =>
    client
      .from('works')
      .select(
        'id, title, original_title, original_language, first_published_year, description, work_authors(position, author:authors(name, sort_name))',
      )
      .in('id', ids),
  );
  if (!works) return null;

  const doc = buildLibraryExport(
    {
      account: profile.data,
      works: works.map(({ work_authors, ...work }): ExportWorkRow => ({
        ...work,
        authors: [...work_authors]
          .sort((a, b) => a.position - b.position)
          .flatMap((link) => (link.author ? [link.author] : [])),
      })),
      editions: editions.map(({ contributors, ...edition }): ExportEditionRow => ({
        ...edition,
        contributors: [...contributors]
          .sort((a, b) => a.position - b.position)
          .map(({ name, role }) => ({ name, role })),
      })),
      copies,
      readings,
      shelves,
      shelfItems,
    },
    now,
  );

  return format === 'csv'
    ? { name: exportFileName(doc, 'csv'), contentType: 'text/csv; charset=utf-8', body: exportToCsv(doc) }
    : {
        name: exportFileName(doc, 'json'),
        contentType: 'application/json; charset=utf-8',
        body: `${JSON.stringify(doc, null, 2)}\n`,
      };
}
