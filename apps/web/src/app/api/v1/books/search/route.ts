import { type FoundWork, findWorksByIdentifiers, listBoscoNames, listOwnWorkStates, searchWorks } from '@libresca/data';
import { catalogAnswers, searchQuery } from '@libresca/domain';
import { type BookSearch, type BookSearchResponse, identifiersOf, matchCatalog, searchBooks } from '@libresca/metadata';
import { getLocale } from 'next-intl/server';
import { type NextRequest, NextResponse } from 'next/server';

import { apiError, authenticateApi } from '@/lib/api/auth';
import { externalLookups, googleBooksKey, metadataHttp, quotaUserFor } from '@/lib/api/metadata';

/** Catalog works returned with the external candidates. */
const catalogResults = 10;

/** What the sources answer when they are not asked. */
const notAsked: BookSearch = { sources: { openlibrary: 'skipped', googlebooks: 'skipped', sbn: 'skipped' }, hits: [] };

/**
 * GET /api/v1/books/search?q=: works in the catalog and works found by Open Library,
 * Google Books and SBN for free text, title or author. External candidates already in the catalog
 * point to their work, so the client can offer it instead of creating a duplicate; `bosco`
 * names the friends who have those works and `mine` the ones the caller has.
 *
 * With `scope=catalog` only the catalog is searched, which takes a moment and no quota;
 * `answered` tells the client whether that is enough or the sources are worth asking.
 */
export async function GET(request: NextRequest) {
  const auth = await authenticateApi(request);
  if (!auth.ok) return auth.response;

  const query = searchQuery(request.nextUrl.searchParams.get('q'));
  if (!query) return apiError('invalid_query', 400);
  const language = await getLocale();
  const catalogOnly = request.nextUrl.searchParams.get('scope') === 'catalog';
  if (!catalogOnly && !externalLookups.take(auth.userId)) return apiError('rate_limited', 429);

  const [catalog, search] = await Promise.all([
    searchWorks(auth.client, query, catalogResults),
    catalogOnly
      ? notAsked
      : searchBooks(query, {
          language,
          askSbn: language === 'it',
          http: metadataHttp(),
          googleBooksKey: googleBooksKey(),
          quotaUser: quotaUserFor(auth.userId),
        }),
  ]);
  const ids = await findWorksByIdentifiers(auth.client, identifiersOf(search.hits));
  const catalogRefs = catalog.map((work) => ({
    id: work.id,
    title: work.title,
    authorNames: work.authors.flatMap((author) => [author.name, ...author.alternate_names]),
  }));

  const candidates = matchCatalog(search.hits, catalogRefs, ids);
  const workIds = [
    ...catalog.map((work) => work.id),
    ...candidates.flatMap((candidate) => (candidate.catalogMatch ? [candidate.catalogMatch.workId] : [])),
  ];
  const [bosco, mine] = await Promise.all([
    listBoscoNames(auth.client, workIds),
    listOwnWorkStates(auth.client, workIds),
  ]);

  const body: BookSearchResponse<FoundWork> = {
    query,
    catalog,
    answered: catalogAnswers(
      query,
      catalog.map((work, index) => ({
        titles: [work.title, ...work.editions.map((edition) => edition.title)],
        authorNames: catalogRefs[index]?.authorNames ?? [],
        languages: work.editions.map((edition) => edition.language),
      })),
      language,
    ),
    sources: search.sources,
    candidates,
    bosco,
    mine,
  };
  return NextResponse.json(body, { headers: { 'Cache-Control': 'private, no-store' } });
}
