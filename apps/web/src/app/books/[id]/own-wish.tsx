'use client';

import type { Wish } from '@libresca/data';
import { type ShareableVisibility, wishNoteMaxLength } from '@libresca/domain';
import { useTranslations } from 'next-intl';
import { useId, useState, useTransition } from 'react';

import { Button } from '@/components/button';
import { VisibilityChoice } from '@/components/visibility-choice';
import { attempt } from '@/lib/attempt';

import { inputClasses } from '../../add/form-field';
import { removeOwnWish, saveOwnWish } from './actions';

/**
 * "Lo vorrei" (F2.7; SCHERMATE_BOSCO.md): puts the book among the wishes, with a note for
 * whoever gives it and "ci tengo molto". A copy of the book fulfils the wish.
 */
export function OwnWish({
  workId,
  wish,
  defaultVisibility,
}: {
  workId: string;
  wish: Wish | null;
  defaultVisibility: ShareableVisibility;
}) {
  const t = useTranslations('wishes');
  const id = useId();
  const [editing, setEditing] = useState(false);
  const [note, setNote] = useState(wish?.note ?? '');
  const [dear, setDear] = useState((wish?.priority ?? 0) > 0);
  const [visibility, setVisibility] = useState<ShareableVisibility>(wish?.visibility ?? defaultVisibility);
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();

  const open = () => {
    setNote(wish?.note ?? '');
    setDear((wish?.priority ?? 0) > 0);
    setVisibility(wish?.visibility ?? defaultVisibility);
    setError(null);
    setEditing(true);
  };

  if (editing) {
    return (
      <form
        aria-label={t('want')}
        className="flex flex-col gap-4 ruled"
        onSubmit={(event) => {
          event.preventDefault();
          start(async () => {
            const result = await attempt(saveOwnWish(workId, { note, dear, visibility }), {
              ok: false,
              issue: 'failed',
            });
            if (result.ok) setEditing(false);
            else setError(t(`errors.${result.issue}`));
          });
        }}
      >
        <div className="flex flex-col gap-1">
          <label htmlFor={`${id}-note`} className="type-label text-text">
            {t('noteLabel')}
          </label>
          <textarea
            id={`${id}-note`}
            rows={2}
            maxLength={wishNoteMaxLength}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            aria-describedby={`${id}-hint`}
            className={inputClasses}
          />
          <p id={`${id}-hint`} className="type-small text-text-muted">
            {t('noteHint')}
          </p>
        </div>
        <label className="flex min-h-[2.75rem] items-center gap-3 type-body text-text">
          <input
            type="checkbox"
            checked={dear}
            onChange={(event) => setDear(event.target.checked)}
            className="size-5 accent-accent"
          />
          {t('dearLabel')}
        </label>
        <VisibilityChoice kind="wish" value={visibility} onChange={setVisibility} />
        {error && (
          <p role="alert" className="type-small text-danger">
            {error}
          </p>
        )}
        <div className="flex flex-wrap gap-3">
          <Button type="submit" disabled={busy}>
            {wish ? t('save') : t('add')}
          </Button>
          <Button type="button" variant="quiet" onClick={() => setEditing(false)}>
            {t('cancel')}
          </Button>
        </div>
      </form>
    );
  }

  if (!wish) {
    return (
      <Button type="button" variant="secondary" className="self-start" onClick={open}>
        {t('want')}
      </Button>
    );
  }

  return (
    <div className="flex flex-col gap-2 cut-corners bg-canopy-soft p-4 text-text">
      <p className="type-title-s">{t('heading')}</p>
      <p className="type-small">
        {t('text')}
        {wish.priority > 0 && ` · ${t('dear')}`}
      </p>
      {wish.note && <p className="type-note wrap-break-word">{wish.note}</p>}
      <p className="type-small text-text-muted">{t('fulfilled')}</p>
      {error && (
        <p role="alert" className="type-small text-danger">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <Button type="button" variant="secondary" onClick={open}>
          {t('edit')}
        </Button>
        <Button
          type="button"
          variant="quiet"
          disabled={busy}
          onClick={() =>
            start(async () => {
              if (!(await attempt(removeOwnWish(workId), false))) setError(t('errors.failed'));
            })
          }
        >
          {t('remove')}
        </Button>
      </div>
    </div>
  );
}
