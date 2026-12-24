'use client';

import type { HandleResult } from '@libresca/data';
import { handleMaxLength } from '@libresca/domain';
import { useTranslations } from 'next-intl';
import { type FormEvent, useId, useState, useTransition } from 'react';

import { Button } from '@/components/button';
import { attempt } from '@/lib/attempt';

import { inputClasses } from '../add/form-field';
import { saveHandle } from './actions';

const card = 'flex flex-col gap-3 ruled';

/** "Il tuo @nome": how friends find the account in "Cerca qualcuno" (F2.1). */
export function HandleForm({ handle, suggestion }: { handle: string | null; suggestion: string }) {
  const t = useTranslations('me.handle');
  const id = useId();
  const [value, setValue] = useState(handle ?? suggestion);
  const [result, setResult] = useState<HandleResult | null>(null);
  const [pending, start] = useTransition();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    start(async () => setResult(await attempt(saveHandle(value), { ok: false, reason: 'failed' })));
  }

  const error = result && !result.ok ? t(`errors.${result.reason}`) : null;
  return (
    <section aria-labelledby={`${id}-heading`} className={card}>
      <h2 id={`${id}-heading`} className="type-heading text-text">
        {t('heading')}
      </h2>
      <p className="type-body text-text-muted">{t('intro')}</p>
      <form onSubmit={submit} className="flex flex-wrap items-end gap-3" noValidate>
        <label className="flex min-w-[12rem] flex-1 flex-col gap-1">
          <span className="type-label text-text">{t('label')}</span>
          <input
            id={id}
            value={value}
            onChange={(event) => setValue(event.target.value)}
            maxLength={handleMaxLength + 5}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            aria-invalid={Boolean(error) || undefined}
            aria-describedby={error ? `${id}-error` : undefined}
            className={inputClasses}
          />
        </label>
        <Button type="submit" variant="secondary" disabled={pending}>
          {t('save')}
        </Button>
      </form>
      {error && (
        <p id={`${id}-error`} role="alert" className="type-small text-danger">
          {error}
        </p>
      )}
      {result?.ok && (
        <p role="status" className="type-small text-success">
          {t('saved', { handle: result.handle })}
        </p>
      )}
    </section>
  );
}
