'use client';

import type { FoundWork } from '@libresca/data';
import { type OwnWorkState, bookHref, editionCoverUrl, preferredEditions } from '@libresca/domain';
import type { BookSearchResponse, CandidateEdition, MatchedCandidate } from '@libresca/metadata/client';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import Link from 'next/link';
import { useEffect, useState } from 'react';

import { BookCover } from '@/components/book-cover';
import { Button } from '@/components/button';
import { ScanIcon } from '@/components/icons';
import { StatusPill } from '@/components/status-pill';
import { findCovers } from '@/lib/find-covers';

const card = 'ruled';

function EditionButton({
  edition,
  onChoose,
}: {
  edition: CandidateEdition;
  onChoose: (edition: CandidateEdition) => void;
}) {
  const t = useTranslations('add.results');
  const details = [
    edition.publisher ?? t('unknownPublisher'),
    edition.publishedYear === undefined ? null : String(edition.publishedYear),
    edition.isbn13 ?? t('noIsbn'),
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <li>
      <button
        type="button"
        onClick={() => onChoose(edition)}
        aria-label={t('chooseEditionLabel', { details })}
        className="flex min-h-[2.75rem] w-full items-center gap-3 frame-chip px-1 text-left type-small text-text"
      >
        <BookCover title={edition.title ?? ''} url={edition.cover?.url} size="small" />
        <span className="wrap-break-word">{details}</span>
      </button>
    </li>
  );
}

/** "Ce l'hai" and the reading, for a work already in the Tana: the answer to "ce l'ho già?". */
function MineLine({ state }: { state?: OwnWorkState }) {
  const t = useTranslations('add.results');
  if (!state) return null;
  return (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
      {state.owned && <span className="cut-corners bg-why px-2 type-label text-text">{t('owned')}</span>}
      {state.status && <StatusPill status={state.status} />}
    </span>
  );
}

/** "Nel tuo Bosco: Marta e Luca", for a work some friends have. */
function BoscoLine({ names }: { names?: string[] }) {
  const t = useTranslations('add.results');
  const format = useFormatter();
  if (!names || names.length === 0) return null;
  return (
    <span className="type-small wrap-break-word text-text">
      {t('bosco', { names: format.list(names, { type: 'conjunction' }) })}
    </span>
  );
}

function Candidate({
  candidate,
  bosco,
  mine,
  onChoose,
}: {
  candidate: MatchedCandidate;
  bosco?: Record<string, string[]>;
  mine?: Record<string, OwnWorkState>;
  onChoose: (candidate: MatchedCandidate, edition: CandidateEdition) => void;
}) {
  const t = useTranslations('add.results');
  const format = useFormatter();
  const match = candidate.catalogMatch;
  return (
    <li className={card}>
      <div className="flex gap-4">
        <BookCover title={candidate.title} url={candidate.cover?.url} />
        <div className="flex min-w-[0] flex-col gap-1">
          <h3 className="type-title wrap-break-word text-text">{candidate.title}</h3>
          {candidate.authors.length > 0 && (
            <p className="type-body wrap-break-word text-text">
              {format.list(candidate.authors, { type: 'conjunction' })}
            </p>
          )}
          <p className="type-small text-text-muted">
            {[
              candidate.firstPublishedYear === undefined ? null : String(candidate.firstPublishedYear),
              candidate.editionCount === undefined ? null : t('knownEditions', { count: candidate.editionCount }),
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
          {match && (
            <Link
              href={bookHref(match.workId, 'search')}
              className="type-label text-link underline decoration-2 underline-offset-4"
            >
              {match.basis === 'identifier' ? t('inCatalog') : t('maybeInCatalog')}
            </Link>
          )}
          {match && <MineLine state={mine?.[match.workId]} />}
          {match && <BoscoLine names={bosco?.[match.workId]} />}
        </div>
      </div>
      <p className="mt-4 mb-2 type-small text-text-muted">{t('chooseEdition')}</p>
      <ul className="flex flex-col gap-2">
        {candidate.editions.map((edition) => (
          <EditionButton
            key={`${edition.source}:${edition.editionId}`}
            edition={edition}
            onChoose={(chosen) => onChoose(candidate, chosen)}
          />
        ))}
      </ul>
    </li>
  );
}

/** Covers found while the results are on screen, for the works with none in the reader's language. */
function useFoundCovers(works: FoundWork[], language: string): Record<string, string> {
  const [found, setFound] = useState<Record<string, string>>({});
  // A string, so that the same works in a new answer do not ask again.
  const wanted = works
    .filter((work) => {
      const own = work.editions.filter((edition) => edition.language === language);
      return (own.length > 0 ? own : work.editions).every((edition) => edition.cover_source === null);
    })
    .map((work) => work.id)
    .join(',');
  useEffect(() => {
    if (!wanted) return;
    const leaving = new AbortController();
    void findCovers(wanted.split(','), leaving.signal).then((covers) => {
      if (!leaving.signal.aborted) setFound((before) => ({ ...before, ...covers }));
    });
    return () => leaving.abort();
  }, [wanted]);
  return found;
}

export function SearchResults({
  results,
  supabaseUrl,
  askingSources,
  onElsewhere,
  onChoose,
  onManual,
  onScan,
}: {
  results: BookSearchResponse<FoundWork>;
  supabaseUrl: string;
  /** The sources are being asked: what follows the catalog is still to come. */
  askingSources: boolean;
  onElsewhere: () => void;
  onChoose: (candidate: MatchedCandidate, edition: CandidateEdition) => void;
  onManual: () => void;
  onScan: () => void;
}) {
  const t = useTranslations('add.results');
  const format = useFormatter();
  const locale = useLocale();
  const foundCovers = useFoundCovers(results.catalog, locale);
  const coverOf = (work: FoundWork) =>
    foundCovers[work.id] ??
    preferredEditions(work.editions, locale)
      .map((edition) => editionCoverUrl(edition, supabaseUrl))
      .find((url) => url !== null);
  // Every source skipped: the search stopped at the catalog, the rest is one tap away.
  const catalogOnly = Object.values(results.sources).every((source) => source === 'skipped');
  const empty = results.catalog.length === 0 && results.candidates.length === 0;
  const sourceDown = Object.values(results.sources).includes('unavailable');

  return (
    <div className="flex flex-col gap-8">
      {sourceDown && <p className="type-small text-text-muted">{t('sourcesDown')}</p>}

      {results.catalog.length > 0 && (
        <section aria-labelledby="catalog-heading" className="flex flex-col gap-3">
          <h2 id="catalog-heading" className="type-heading text-text">
            {t('catalog')}
          </h2>
          <ul className="flex flex-col gap-3">
            {results.catalog.map((work) => (
              <li key={work.id}>
                <Link href={bookHref(work.id, 'search')} className={`${card} flex items-center gap-4`}>
                  <BookCover title={work.title} url={coverOf(work)} size="small" />
                  <span className="flex min-w-[0] flex-col">
                    <span className="type-title-s wrap-break-word text-text">{work.title}</span>
                    {work.authors.length > 0 && (
                      <span className="type-small wrap-break-word text-text-muted">
                        {format.list(
                          work.authors.map((author) => author.name),
                          { type: 'conjunction' },
                        )}
                      </span>
                    )}
                    {!work.editions.some((edition) => edition.language === null || edition.language === locale) && (
                      <span className="type-small text-text-muted">{t('foreignOnly')}</span>
                    )}
                    <MineLine state={results.mine?.[work.id]} />
                    <BoscoLine names={results.bosco?.[work.id]} />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {results.candidates.length > 0 && (
        <section aria-labelledby="found-heading" className="flex flex-col gap-3">
          <h2 id="found-heading" className="type-heading text-text">
            {t('found')}
          </h2>
          <ul className="flex flex-col gap-4">
            {results.candidates.map((candidate) => (
              <Candidate
                key={candidate.key}
                candidate={candidate}
                bosco={results.bosco}
                mine={results.mine}
                onChoose={onChoose}
              />
            ))}
          </ul>
        </section>
      )}

      {!askingSources && (
        <div className="flex flex-col items-start gap-2">
          <p className="type-body text-text">{empty ? t('empty') : t('notThere')}</p>
          <div className="flex flex-wrap gap-2">
            {catalogOnly && (
              <Button type="button" onClick={onElsewhere}>
                {t('elsewhere')}
              </Button>
            )}
            <Button type="button" variant="secondary" onClick={onManual}>
              {t('manual')}
            </Button>
            <Button type="button" variant="secondary" onClick={onScan}>
              <ScanIcon />
              {t('scan')}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
