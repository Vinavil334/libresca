'use client';

import type { SendSporesResult } from '@libresca/data';
import { type RecipientHint, sporeNoteMaxLength } from '@libresca/domain';
import { useFormatter, useTranslations } from 'next-intl';
import Link from 'next/link';
import { useId, useState, useTransition } from 'react';

import { Avatar } from '@/components/avatar';
import { Button } from '@/components/button';

import { inputClasses } from '../../add/form-field';
import { sendSpore } from '../../spores/actions';

export interface SporeFriend {
  id: string;
  name: string;
  hint: RecipientHint | null;
}

/**
 * "Manda una spora" (F2.6; SCHERMATE_BOSCO.md): friends to pick, with what they already have
 * to do with the book, two lines on why, and a button that names who gets it.
 */
export function SendSpore({ workId, title, friends }: { workId: string; title: string; friends: SporeFriend[] }) {
  const t = useTranslations('spores.send');
  const format = useFormatter();
  const id = useId();
  const [open, setOpen] = useState(false);
  const [chosen, setChosen] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const [result, setResult] = useState<SendSporesResult | null>(null);
  const [busy, start] = useTransition();

  if (friends.length === 0) return null;
  if (result?.ok) {
    return (
      <p role="status" className="type-body text-text">
        {t('sent', { count: result.sent })}{' '}
        <Link href="/spores?side=sent" className="text-link underline underline-offset-4">
          {t('openSpores')}
        </Link>
      </p>
    );
  }
  if (!open) {
    return (
      <Button type="button" variant="secondary" className="self-start" onClick={() => setOpen(true)}>
        {t('open')}
      </Button>
    );
  }

  const names = friends.filter((friend) => chosen.includes(friend.id)).map((friend) => friend.name);
  const toggle = (friendId: string) =>
    setChosen((current) =>
      current.includes(friendId) ? current.filter((item) => item !== friendId) : [...current, friendId],
    );

  return (
    <form
      aria-labelledby={`${id}-heading`}
      className="flex flex-col gap-4 rounded-card border-(length:--border-ink) border-border bg-surface-raised p-4 shadow-lift"
      onSubmit={(event) => {
        event.preventDefault();
        start(async () => setResult(await sendSpore(workId, chosen, note)));
      }}
    >
      <div className="flex flex-col gap-1">
        <h3 id={`${id}-heading`} className="type-title text-text">
          {t('heading')}
        </h3>
        <p className="type-small wrap-break-word text-text-muted">{t('subtitle', { title })}</p>
      </div>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 type-label text-text">{t('who')}</legend>
        <ul className="flex flex-wrap gap-2">
          {friends.map((friend) => (
            <li key={friend.id}>
              <label className="flex min-h-[2.75rem] cursor-pointer items-center gap-2 rounded-pill border-(length:--border-ink) border-border bg-surface py-1 pr-3 pl-1 has-checked:bg-canopy-soft">
                <input
                  type="checkbox"
                  className="sr-only"
                  checked={chosen.includes(friend.id)}
                  onChange={() => toggle(friend.id)}
                />
                <Avatar name={friend.name} />
                <span className="flex flex-col">
                  <span className="type-label text-text">{friend.name}</span>
                  {friend.hint && <span className="type-small text-text-muted">{t(`hints.${friend.hint}`)}</span>}
                </span>
              </label>
            </li>
          ))}
        </ul>
        <p className="type-small text-text-muted">{t('alone')}</p>
      </fieldset>
      <div className="flex flex-col gap-1">
        <label htmlFor={`${id}-note`} className="type-label text-text">
          {t('noteLabel')}
        </label>
        <textarea
          id={`${id}-note`}
          rows={3}
          maxLength={sporeNoteMaxLength}
          value={note}
          onChange={(event) => setNote(event.target.value)}
          aria-describedby={`${id}-hint`}
          className={`${inputClasses} type-note`}
        />
        <p id={`${id}-hint`} className="type-small text-text-muted">
          {t('noteHint')}
        </p>
      </div>
      {result && !result.ok && (
        <p role="alert" className="type-small text-danger">
          {t(`errors.${result.reason}`)}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" disabled={busy || names.length === 0}>
          {names.length > 0 ? t('submit', { names: format.list(names, { type: 'conjunction' }) }) : t('submitNone')}
        </Button>
        <Button type="button" variant="quiet" onClick={() => setOpen(false)}>
          {t('cancel')}
        </Button>
      </div>
    </form>
  );
}
