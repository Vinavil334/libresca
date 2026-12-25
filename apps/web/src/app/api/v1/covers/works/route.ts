import { fillWorkCovers } from '@libresca/data';
import { editionCoverUrl } from '@libresca/domain';
import { getLocale } from 'next-intl/server';
import { type NextRequest, NextResponse } from 'next/server';

import { apiError, authenticateApi } from '@/lib/api/auth';
import { coverSourcesFor } from '@/lib/api/cover-sources';
import { coverIsMissing, coverLookups, rememberMissingCover } from '@/lib/api/metadata';
import { supabaseEnv } from '@/lib/supabase/env';

export const maxDuration = 30;
const budgetMs = 12_000;
/** As many works as a search shows from the catalog. */
const maxWorks = 10;
const uuid = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/**
 * POST /api/v1/covers/works: looks for the covers of the works on screen that have none in
 * the reader's language, saves the ones found and returns their addresses by work id.
 * Body: `{ "workIds": string[] }`, at most ten; answer: `{ "covers": { [workId]: url } }`.
 */
export async function POST(request: NextRequest) {
  const auth = await authenticateApi(request);
  if (!auth.ok) return auth.response;

  const body = ((await request.json().catch(() => ({}))) ?? {}) as { workIds?: unknown };
  const asked: unknown[] = Array.isArray(body.workIds) ? body.workIds : [];
  const workIds = [...new Set(asked.filter((id): id is string => typeof id === 'string' && uuid.test(id)))];

  const filled = await fillWorkCovers(
    auth.client,
    coverSourcesFor(auth.client, auth.userId),
    workIds.slice(0, maxWorks),
    {
      language: await getLocale(),
      budgetMs,
      mayAsk: (isbn13) => !coverIsMissing(isbn13) && coverLookups.take(auth.userId),
      onMissing: rememberMissingCover,
    },
  );
  if (!filled) return apiError('failed', 500);

  const { url } = supabaseEnv();
  const covers = Object.fromEntries(
    Object.entries(filled).map(([workId, cover]) => [workId, editionCoverUrl(cover, url)]),
  );
  return NextResponse.json({ covers }, { headers: { 'Cache-Control': 'no-store' } });
}
