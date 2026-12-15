import type { Spore } from '@libresca/data';
import { type SporeStep, bookHref, editionCoverUrl, sporeStepIndex, sporeSteps } from '@libresca/domain';
import { useFormatter, useTranslations } from 'next-intl';
import Link from 'next/link';
import type { ReactNode } from 'react';

import { BookCover } from '@/components/book-cover';
import { supabaseEnv } from '@/lib/supabase/env';

/** The four steps of a spore, with shape and word: Ricevuta, In Dispensa, Letta, Grazie. */
export function SporeSteps({ spore }: { spore: Pick<Spore, 'status'> }) {
  const t = useTranslations('spores.steps');
  const reached = sporeStepIndex(spore.status === 'dismissed' ? 'received' : spore.status);
  return (
    <ol aria-label={t('label')} className="flex flex-wrap gap-x-3 gap-y-1">
      {sporeSteps.map((step: SporeStep, index) => {
        const done = index <= reached;
        return (
          <li
            key={step}
            aria-current={index === reached ? 'step' : undefined}
            className={`inline-flex items-center gap-1 type-small ${done ? 'text-text' : 'text-text-muted'}`}
          >
            <span
              aria-hidden
              className={`size-[0.75rem] rounded-pill border-(length:--border-ink) ${done ? 'border-border bg-accent' : 'border-text-muted'}`}
            />
            {t(step)}
          </li>
        );
      })}
    </ol>
  );
}

/** The book of a spore: cover and title, linking to the book page. */
export function SporeBook({ spore, children }: { spore: Spore; children?: ReactNode }) {
  const { url } = supabaseEnv();
  const title = spore.work?.title ?? '';
  const edition = spore.work?.editions.find((item) => item.cover_id || item.cover_path) ?? null;
  return (
    <div className="flex items-start gap-3">
      <BookCover title={title} author={spore.work?.authors[0]?.name} url={editionCoverUrl(edition, url)} size="small" />
      <div className="flex min-w-[0] flex-1 flex-col gap-1">
        <Link
          href={bookHref(spore.work_id, 'spore')}
          className="type-title-s wrap-break-word underline underline-offset-4"
        >
          {title}
        </Link>
        {children}
      </div>
    </div>
  );
}

/** "Una spora da Pietro" · "2 giorni fa", the note large, the book and the steps. */
export function SporeTicket({
  spore,
  showBook = true,
  children,
}: {
  spore: Spore;
  showBook?: boolean;
  children?: ReactNode;
}) {
  const t = useTranslations('spores');
  const format = useFormatter();
  return (
    <article className="flex flex-col gap-3 rounded-card border-(length:--border-ink) border-dashed border-border bg-ticket p-4 text-text shadow-lift">
      <header className="flex flex-wrap items-baseline justify-between gap-x-3">
        <h3 className="type-title-s wrap-break-word">{t('from', { name: spore.from_name })}</h3>
        <time dateTime={spore.created_at} className="type-small text-text-muted">
          {format.relativeTime(new Date(spore.created_at))}
        </time>
      </header>
      {spore.note && <p className="type-note wrap-break-word whitespace-pre-line">{spore.note}</p>}
      {showBook && <SporeBook spore={spore} />}
      {spore.status === 'dismissed' ? (
        <p className="type-small text-text-muted">{t('dismissed')}</p>
      ) : (
        <SporeSteps spore={spore} />
      )}
      {children}
    </article>
  );
}
