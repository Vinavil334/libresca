'use client';

import { type DueChoice, dueChoices, localDate } from '@libresca/domain';
import { useTranslations } from 'next-intl';
import { useId, useState, useTransition } from 'react';

import { Button } from '@/components/button';
import { attempt } from '@/lib/attempt';

import { inputClasses } from '../add/form-field';
import { answerRequest, handOver, markReturned, remind, withdrawRequest } from './actions';

/** The user's date, so "today" means the same day for them and for the database. */
const today = () => localDate(new Date());

const actions = {
  handOver: (id: string) => handOver(id, today()),
  returned: (id: string) => markReturned(id, today()),
  remind: (id: string) => remind(id),
  withdraw: (id: string) => withdrawRequest(id),
};

/** One tap on a loan ("L'ho dato", "È tornato", "Ricordalo a…", "Ritira"), with its failure. */
export function LoanButton({
  loanId,
  action,
  label,
  variant = 'primary',
}: {
  loanId: string;
  action: keyof typeof actions;
  label: string;
  variant?: 'primary' | 'secondary' | 'quiet';
}) {
  const t = useTranslations('loans');
  const [failed, setFailed] = useState(false);
  const [busy, start] = useTransition();
  return (
    <div className="flex flex-col gap-1">
      <Button
        type="button"
        variant={variant}
        disabled={busy}
        onClick={() => start(async () => setFailed(!(await attempt(actions[action](loanId), false))))}
      >
        {label}
      </Button>
      {failed && (
        <p role="alert" className="type-small text-danger">
          {t('failed')}
        </p>
      )}
    </div>
  );
}

/** "Luca bussa alla tana": when it should come back, then "Prestalo a Luca" or "Non ora". */
export function AnswerRequest({ loanId, name }: { loanId: string; name: string }) {
  const t = useTranslations('loans.requests');
  const tErrors = useTranslations('loans.errors');
  const id = useId();
  const [due, setDue] = useState<DueChoice>('none');
  const [date, setDate] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();

  const answer = (accept: boolean) =>
    start(async () => {
      const result = await attempt(
        answerRequest(loanId, accept ? { accept, due, date } : { accept }, today()),
        'failed',
      );
      setError(result === 'done' ? null : tErrors(result));
    });

  return (
    <div className="flex flex-col gap-3">
      <fieldset className="flex flex-col gap-1">
        <legend className="mb-1 type-label">{t('due')}</legend>
        {dueChoices.map((choice) => (
          <label key={choice} className="flex min-h-[2.75rem] items-center gap-3 type-body">
            <input
              type="radio"
              name={`${id}-due`}
              checked={due === choice}
              onChange={() => setDue(choice)}
              className="size-5 accent-accent"
            />
            {t(`dueChoices.${choice}`)}
          </label>
        ))}
        {due === 'date' && (
          <label className="flex flex-col gap-1">
            <span className="type-label">{t('dueDate')}</span>
            <input
              type="date"
              min={today()}
              value={date}
              onChange={(event) => setDate(event.target.value)}
              className={inputClasses}
            />
          </label>
        )}
      </fieldset>
      <p className="type-small">{t('acceptNote')}</p>
      {error && (
        <p role="alert" className="type-small text-danger">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <Button type="button" disabled={busy} onClick={() => answer(true)}>
          {t('accept', { name })}
        </Button>
        <Button type="button" variant="secondary" disabled={busy} onClick={() => answer(false)}>
          {t('notNow')}
        </Button>
      </div>
      <p className="type-small">{t('notNowNote', { name })}</p>
    </div>
  );
}
