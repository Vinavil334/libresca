'use client';

import { type ShareableVisibility, shareableVisibilities } from '@libresca/domain';
import { useTranslations } from 'next-intl';
import { useId } from 'react';

/**
 * "Chi la vede?" (SCHERMATE_BOSCO.md, "Chi la vede"): the friends or only the owner,
 * for a copy or a reading. Public waits for the opening.
 */
export function VisibilityChoice({
  kind,
  value,
  onChange,
}: {
  kind: 'copy' | 'reading' | 'wish';
  value: ShareableVisibility;
  onChange: (value: ShareableVisibility) => void;
}) {
  const t = useTranslations('visibility');
  const id = useId();
  return (
    <fieldset className="flex flex-col">
      <legend className="mb-2 type-label text-text">{t(kind === 'wish' ? 'wishQuestion' : 'question')}</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {shareableVisibilities.map((visibility) => (
          <label
            key={visibility}
            className="flex min-h-[3rem] items-start gap-2 rounded-card border-(length:--border-ink) border-border bg-surface-raised p-3 text-text has-checked:bg-honey has-checked:text-on-honey"
          >
            <input
              type="radio"
              name={`${id}-visibility`}
              value={visibility}
              checked={value === visibility}
              onChange={() => onChange(visibility)}
              aria-describedby={`${id}-${visibility}`}
              className="mt-[0.125rem] size-5 shrink-0 accent-accent"
            />
            <span className="flex flex-col gap-1">
              <span className="type-body-strong">{t(visibility)}</span>
              <span id={`${id}-${visibility}`} className="type-small">
                {t(`${kind}.${visibility}`)}
              </span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
