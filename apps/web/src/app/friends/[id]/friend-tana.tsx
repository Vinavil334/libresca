'use client';

import {
  type FriendTanaBook,
  type FriendTanaFilter,
  friendTanaFilters,
  matchesFriendTana,
  sortTana,
} from '@libresca/domain';
import { useLocale, useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';

import { BookRow, type TanaEntry } from '@/components/book-row';
import { buttonClasses } from '@/components/button';
import { SearchIcon } from '@/components/icons';

export type FriendTanaEntry = FriendTanaBook & Pick<TanaEntry, 'coverUrl'>;

/** A friend's Tana in read only (SCHERMATE_BOSCO.md, "Tana di un amico"): search, chips and rows. */
export function FriendTana({ name, books }: { name: string; books: FriendTanaEntry[] }) {
  const t = useTranslations('friendTana');
  const locale = useLocale();
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState<FriendTanaFilter[]>([]);
  const sorted = useMemo(() => sortTana(books, 'recent', locale), [books, locale]);
  const shown = sorted.filter((book) => matchesFriendTana(book, query, filters));
  const toggle = (filter: FriendTanaFilter) =>
    setFilters((current) => (current.includes(filter) ? current.filter((f) => f !== filter) : [...current, filter]));

  return (
    <div className="flex flex-col gap-4">
      <label className="flex min-h-[3rem] items-center gap-2 rounded-pill border-(length:--border-ink) border-border bg-surface-raised px-4 text-text">
        <SearchIcon />
        <span className="sr-only">{t('search', { name })}</span>
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t('search', { name })}
          className="min-w-[0] flex-1 bg-transparent type-body text-text outline-none placeholder:text-text-muted"
        />
      </label>
      <div role="group" aria-label={t('filtersLabel', { name })} className="flex flex-wrap gap-2">
        {friendTanaFilters.map((filter) => (
          <button
            key={filter}
            type="button"
            aria-pressed={filters.includes(filter)}
            onClick={() => toggle(filter)}
            className={`inline-flex min-h-[2.75rem] items-center rounded-pill border-(length:--border-ink) border-border px-4 type-label ${filters.includes(filter) ? 'bg-honey text-on-honey' : 'bg-surface-raised text-text'}`}
          >
            {t(`filters.${filter}`)}
          </button>
        ))}
      </div>
      <p role="status" className="type-small text-text-muted">
        {t('count', { count: shown.length })}
      </p>
      {shown.length > 0 ? (
        <ul className="flex flex-col gap-3">
          {shown.map((book) => (
            <BookRow key={book.workId} book={book} note={book.youOwn ? t('youOwn') : null} from="friend_tana" />
          ))}
        </ul>
      ) : (
        <div className="flex flex-col items-start gap-3 rounded-card border-(length:--border-ink) border-border bg-surface-raised p-4">
          <p className="type-body text-text">{t('noResults')}</p>
          <button
            type="button"
            onClick={() => {
              setFilters([]);
              setQuery('');
            }}
            className={buttonClasses('secondary')}
          >
            {t('clear')}
          </button>
        </div>
      )}
    </div>
  );
}
