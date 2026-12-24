'use client';

import { type SporeAction, type SporeStatus, sporeThanksMaxLength } from '@libresca/domain';
import { useTranslations } from 'next-intl';
import { useId, useState, useTransition } from 'react';

import { Button } from '@/components/button';
import { attempt } from '@/lib/attempt';

import { inputClasses } from '../add/form-field';
import { answer } from './actions';

/**
 * The recipient's answers to a spore. A new one: "Mettilo in Dispensa", "L'ho già letto",
 * "Non fa per me". One read and not yet thanked: "Di' grazie" with two optional lines.
 */
export function SporeActions({ sporeId, status, name }: { sporeId: string; status: SporeStatus; name: string }) {
  const t = useTranslations('spores');
  const id = useId();
  const [thanking, setThanking] = useState(false);
  const [thanks, setThanks] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();

  const run = (action: SporeAction, note?: string) =>
    start(async () => {
      const result = await attempt(answer(sporeId, action, note), 'failed');
      setError(result === 'done' ? null : result === 'too_long' ? t('thanksTooLong') : t('failed'));
      if (result === 'done') setThanking(false);
    });

  if (thanking) {
    return (
      <form
        className="flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          run('thank', thanks);
        }}
      >
        <label htmlFor={`${id}-thanks`} className="type-label text-text">
          {t('thanksLabel', { name })}
        </label>
        <textarea
          id={`${id}-thanks`}
          rows={2}
          maxLength={sporeThanksMaxLength}
          value={thanks}
          onChange={(event) => setThanks(event.target.value)}
          className={`${inputClasses} type-note`}
        />
        {error && (
          <p role="alert" className="type-small text-danger">
            {error}
          </p>
        )}
        <div className="flex flex-wrap gap-3">
          <Button type="submit" disabled={busy}>
            {t('thanksSend')}
          </Button>
          <Button type="button" variant="quiet" onClick={() => setThanking(false)}>
            {t('cancel')}
          </Button>
        </div>
      </form>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-3">
        {(status === 'received' || status === 'dismissed') && (
          <>
            <Button type="button" disabled={busy} onClick={() => run('save')}>
              {t('actions.save')}
            </Button>
            <Button type="button" variant="secondary" disabled={busy} onClick={() => run('read')}>
              {t('actions.read')}
            </Button>
          </>
        )}
        {status === 'saved' && (
          <Button type="button" variant="secondary" disabled={busy} onClick={() => run('read')}>
            {t('actions.read')}
          </Button>
        )}
        {status === 'read' && (
          <Button type="button" disabled={busy} onClick={() => setThanking(true)}>
            {t('actions.thank')}
          </Button>
        )}
        {(status === 'received' || status === 'saved') && (
          <Button type="button" variant="quiet" disabled={busy} onClick={() => run('dismiss')}>
            {t('actions.dismiss')}
          </Button>
        )}
      </div>
      {error && (
        <p role="alert" className="type-small text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
