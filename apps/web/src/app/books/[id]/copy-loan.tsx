'use client';

import type { LendResult, Loan } from '@libresca/data';
import { type ManualLoanIssue, isCalm, localDate } from '@libresca/domain';
import { useFormatter, useTranslations } from 'next-intl';
import Link from 'next/link';
import { useId, useState, useTransition } from 'react';

import { Button } from '@/components/button';

import { inputClasses } from '../../add/form-field';
import { LoanButton } from '../../loans/loan-actions';
import { lendOwnCopy } from './actions';

export interface FriendChoice {
  id: string;
  name: string;
}

const today = () => localDate(new Date());
const noon = (date: string) => new Date(`${date}T12:00:00`);

/**
 * The loans of one copy on the book page (F2.5): the trip under way with its next step,
 * the requests waiting in Prestiti, the last trip, and "Prestalo a qualcuno".
 */
export function CopyLoan({
  workId,
  copyId,
  loans,
  friends,
}: {
  workId: string;
  copyId: string;
  loans: Loan[];
  friends: FriendChoice[];
}) {
  const t = useTranslations('copies.loan');
  const format = useFormatter();
  const [lending, setLending] = useState(false);
  const mine = loans.filter((loan) => loan.copy_id === copyId);
  const open = mine.find((loan) => loan.status === 'accepted' || loan.status === 'lent');
  const requests = mine.filter((loan) => loan.status === 'requested').length;
  const last = mine
    .filter((loan) => loan.status === 'returned' && loan.returned_on)
    .sort((a, b) => (b.returned_on ?? '').localeCompare(a.returned_on ?? ''))[0];
  const name = (loan: Loan) => loan.borrower_name ?? '';

  return (
    <div className="flex flex-col gap-2">
      {open?.status === 'accepted' && (
        <div className="flex flex-col gap-2 rounded-card border-(length:--border-ink) border-border bg-honey p-3 text-on-honey">
          <p className="type-body-strong">{t('toHandOver', { name: name(open) })}</p>
          <div className="self-start">
            <LoanButton loanId={open.id} action="handOver" label={t('handOver')} />
          </div>
        </div>
      )}
      {open?.status === 'lent' && (
        <div className="flex flex-col gap-2 rounded-card border-(length:--border-ink) border-dashed border-border bg-ticket p-3 text-text">
          <p className="type-body-strong">
            {isCalm(open, today()) ? t('atCalm', { name: name(open) }) : t('at', { name: name(open) })}
          </p>
          {open.lent_on && <p className="type-small text-text-muted">{t('since', { date: noon(open.lent_on) })}</p>}
          <div className="self-start">
            <LoanButton loanId={open.id} action="returned" label={t('returned')} />
          </div>
        </div>
      )}
      {requests > 0 && (
        <Link href="/loans" className="type-small text-link underline underline-offset-4">
          {t('requests', { count: requests })}
        </Link>
      )}
      {last?.returned_on && (
        <p className="type-small text-text-muted">
          {t('past', { name: name(last), year: format.dateTime(noon(last.returned_on), { year: 'numeric' }) })}
        </p>
      )}
      {!open &&
        (lending ? (
          <LendForm workId={workId} copyId={copyId} friends={friends} onDone={() => setLending(false)} />
        ) : (
          <Button type="button" variant="quiet" className="self-start" onClick={() => setLending(true)}>
            {t('lend')}
          </Button>
        ))}
    </div>
  );
}

/** "Prestalo a qualcuno": a friend or someone else by name, and two optional dates. */
function LendForm({
  workId,
  copyId,
  friends,
  onDone,
}: {
  workId: string;
  copyId: string;
  friends: FriendChoice[];
  onDone: () => void;
}) {
  const t = useTranslations('copies.loan');
  const id = useId();
  const [who, setWho] = useState<string>(friends[0]?.id ?? 'other');
  const [otherName, setOtherName] = useState('');
  const [lentOn, setLentOn] = useState('');
  const [dueOn, setDueOn] = useState('');
  const [result, setResult] = useState<LendResult | null>(null);
  const [busy, start] = useTransition();
  const issue = (path: ManualLoanIssue['path']) =>
    result && !result.ok && result.reason === 'invalid' ? result.issues.find((item) => item.path === path) : undefined;

  const borrowerIssue = issue('borrower');
  const lentIssue = issue('lentOn');
  const dueIssue = issue('dueOn');

  return (
    <form
      noValidate
      className="flex flex-col gap-4 rounded-card border-(length:--border-ink) border-border bg-surface p-3"
      onSubmit={(event) => {
        event.preventDefault();
        start(async () => {
          const saved = await lendOwnCopy(
            workId,
            copyId,
            who === 'other' ? { borrowerName: otherName, lentOn, dueOn } : { borrowerId: who, lentOn, dueOn },
            today(),
          );
          setResult(saved);
          if (saved.ok) onDone();
        });
      }}
    >
      <fieldset className="flex flex-col gap-1">
        <legend className="mb-1 type-label text-text">{t('who')}</legend>
        {[...friends, { id: 'other', name: t('someoneElse') }].map((choice) => (
          <label key={choice.id} className="flex min-h-[2.75rem] items-center gap-3 type-body text-text">
            <input
              type="radio"
              name={`${id}-who`}
              checked={who === choice.id}
              onChange={() => setWho(choice.id)}
              className="size-5 accent-accent"
            />
            {choice.name}
          </label>
        ))}
      </fieldset>
      {who === 'other' && (
        <div className="flex flex-col gap-1">
          <label htmlFor={`${id}-name`} className="type-label text-text">
            {t('name')}
          </label>
          <input
            id={`${id}-name`}
            value={otherName}
            onChange={(event) => setOtherName(event.target.value)}
            aria-invalid={Boolean(borrowerIssue) || undefined}
            aria-describedby={`${id}-name-hint`}
            className={inputClasses}
          />
          <p id={`${id}-name-hint`} className="type-small text-text-muted">
            {t('nameHint')}
          </p>
        </div>
      )}
      {borrowerIssue && <p className="type-small text-danger">{t(`errors.${borrowerIssue.code}`)}</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1">
          <span className="type-label text-text">{t('lentOn')}</span>
          <input
            type="date"
            max={today()}
            value={lentOn}
            onChange={(event) => setLentOn(event.target.value)}
            aria-invalid={Boolean(lentIssue) || undefined}
            className={inputClasses}
          />
          {lentIssue && <span className="type-small text-danger">{t(`errors.${lentIssue.code}`)}</span>}
        </label>
        <label className="flex flex-col gap-1">
          <span className="type-label text-text">{t('dueOn')}</span>
          <input
            type="date"
            value={dueOn}
            onChange={(event) => setDueOn(event.target.value)}
            aria-invalid={Boolean(dueIssue) || undefined}
            className={inputClasses}
          />
          {dueIssue && <span className="type-small text-danger">{t(`errors.${dueIssue.code}`)}</span>}
        </label>
      </div>
      <p className="type-small text-text-muted">{t('datesHint')}</p>
      {result && !result.ok && result.reason !== 'invalid' && (
        <p role="alert" className="type-small text-danger">
          {t(`errors.${result.reason}`)}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" disabled={busy}>
          {t('save')}
        </Button>
        <Button type="button" variant="quiet" onClick={onDone}>
          {t('cancel')}
        </Button>
      </div>
    </form>
  );
}
