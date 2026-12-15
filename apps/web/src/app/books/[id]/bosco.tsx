import type { Loan } from '@libresca/data';
import { type BoscoEntry, noteLine } from '@libresca/domain';
import { useTranslations } from 'next-intl';
import Link from 'next/link';

import { Avatar } from '@/components/avatar';
import { RatingNumber } from '@/components/mushroom-rating';
import { StatusPill } from '@/components/status-pill';

import { AskLoan } from './ask-loan';

/** A friend and this book: what they own, where their reading stands, a line of their notes. */
function FriendRow({ entry }: { entry: BoscoEntry }) {
  const t = useTranslations('book.bosco');
  const { friend } = entry;
  return (
    <li className="flex items-start gap-3">
      <Avatar name={friend.name} />
      <div className="flex min-w-[0] flex-1 flex-col gap-1">
        <Link
          href={`/friends/${friend.id}`}
          aria-label={t('openTana', { name: friend.name })}
          className="type-body-strong wrap-break-word text-link underline underline-offset-4"
        >
          {friend.name}
        </Link>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {entry.copies > 0 && (
            <span className="type-small text-text-muted">{entry.lendable ? t('lendable') : t('owns')}</span>
          )}
          {entry.status && <StatusPill status={entry.status} readCount={entry.readCount} />}
          {entry.ratingQuarter !== null && <RatingNumber ratingQuarter={entry.ratingQuarter} />}
          {entry.wishes && <span className="type-small text-text-muted">{t('wishes')}</span>}
        </div>
        {entry.review && <p className="type-note wrap-break-word text-text">{noteLine(entry.review)}</p>}
      </div>
    </li>
  );
}

/**
 * "Nel tuo Bosco" (F2.4; SCHERMATE_BOSCO.md): the friends who own this book or have read
 * it, who can lend it first, with "Chiedilo a…" (F2.5).
 */
export function Bosco({
  workId,
  entries,
  borrowed,
}: {
  workId: string;
  entries: BoscoEntry[];
  /** The caller's open loans of this book as borrower: asked, to pick up or at home. */
  borrowed: Loan[];
}) {
  const t = useTranslations('book.bosco');
  if (entries.length === 0) return null;
  const [first, ...rest] = entries;
  const lender = first?.lendable ? first : null;
  const others = lender ? rest : entries;
  const fromLender = lender && borrowed.find((loan) => loan.lender_id === lender.friend.id);

  return (
    <section aria-labelledby="bosco-heading" className="flex flex-col gap-3">
      <h2 id="bosco-heading" className="type-heading text-text">
        {t('heading')}
      </h2>
      {lender && (
        <div className="flex items-start gap-3 rounded-card border-(length:--border-ink) border-border bg-why p-4">
          <Avatar name={lender.friend.name} />
          <div className="flex min-w-[0] flex-1 flex-col gap-1">
            <Link
              href={`/friends/${lender.friend.id}`}
              className="type-title-s wrap-break-word text-text underline underline-offset-4"
            >
              {t('lendTitle', { name: lender.friend.name })}
            </Link>
            <p className="type-small text-text">{lender.askableCopyId ? t('lendText') : t('travelling')}</p>
            {lender.status && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <StatusPill status={lender.status} readCount={lender.readCount} />
                {lender.ratingQuarter !== null && <RatingNumber ratingQuarter={lender.ratingQuarter} />}
              </div>
            )}
            {lender.review && <p className="type-note wrap-break-word text-text">{noteLine(lender.review)}</p>}
            {fromLender ? (
              <p className="type-body text-text">
                {fromLender.status === 'requested'
                  ? t('alreadyAsked', { name: lender.friend.name })
                  : t('withYou', { name: lender.friend.name })}
              </p>
            ) : (
              lender.askableCopyId && (
                <AskLoan workId={workId} copyId={lender.askableCopyId} name={lender.friend.name} />
              )
            )}
          </div>
        </div>
      )}
      {others.length > 0 && (
        <ul className="flex flex-col gap-4 rounded-card border-(length:--border-ink) border-border bg-surface-raised p-4">
          {others.map((entry) => (
            <FriendRow key={entry.friend.id} entry={entry} />
          ))}
        </ul>
      )}
    </section>
  );
}
