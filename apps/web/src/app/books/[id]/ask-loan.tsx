'use client';

import type { LoanRequestResult } from '@libresca/data';
import { loanNoteMaxLength } from '@libresca/domain';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useId, useState, useTransition } from 'react';

import { Button } from '@/components/button';
import { attempt } from '@/lib/attempt';

import { inputClasses } from '../../add/form-field';
import { askForLoan } from './actions';

/**
 * "Chiedilo a Marta" (SCHERMATE_BOSCO.md, "Chiedilo a un amico"): two optional lines,
 * then the request, which the friend finds in their Prestiti.
 */
export function AskLoan({ workId, copyId, name }: { workId: string; copyId: string; name: string }) {
  const t = useTranslations('book.bosco');
  const id = useId();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState('');
  const [result, setResult] = useState<LoanRequestResult | null>(null);
  const [busy, start] = useTransition();

  if (result === 'requested') {
    return (
      <p role="status" className="type-body text-text">
        {t('asked')}{' '}
        <Link href="/loans?side=borrowed" className="text-link underline decoration-2 underline-offset-4">
          {t('openLoans')}
        </Link>
      </p>
    );
  }
  if (!open) {
    return (
      <Button type="button" className="self-start" onClick={() => setOpen(true)}>
        {t('ask', { name })}
      </Button>
    );
  }
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        start(async () => setResult(await attempt(askForLoan(workId, copyId, note), 'failed')));
      }}
    >
      <label htmlFor={`${id}-note`} className="type-label text-text">
        {t('askNote', { name })}
      </label>
      <textarea
        id={`${id}-note`}
        rows={2}
        maxLength={loanNoteMaxLength}
        value={note}
        onChange={(event) => setNote(event.target.value)}
        aria-describedby={`${id}-hint`}
        className={inputClasses}
      />
      <p id={`${id}-hint`} className="type-small text-text-muted">
        {t('askHint', { name })}
      </p>
      {result && (
        <p role="alert" className="type-small text-danger">
          {t(`errors.${result}`)}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" disabled={busy}>
          {t('send')}
        </Button>
        <Button type="button" variant="quiet" onClick={() => setOpen(false)}>
          {t('cancel')}
        </Button>
      </div>
    </form>
  );
}
