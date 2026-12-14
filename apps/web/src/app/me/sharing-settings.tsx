'use client';

import type { OwnSharing } from '@libresca/data';
import { shareableVisibilities } from '@libresca/domain';
import { useTranslations } from 'next-intl';
import { useId, useState, useTransition } from 'react';

import { saveSharing } from './actions';

const card = 'flex flex-col gap-4 rounded-card border-(length:--border-ink) border-border bg-surface-raised p-4';

/**
 * "Chi vede cosa" (SCHERMATE_BOSCO.md, "Tu e la privacy"): the default for new books and
 * readings, and whether they help the friends' recommendations. Each change saves at once.
 */
export function SharingSettings({ initial }: { initial: OwnSharing }) {
  const t = useTranslations('me.sharing');
  const tVisibility = useTranslations('visibility');
  const id = useId();
  const [settings, setSettings] = useState(initial);
  const [failed, setFailed] = useState(false);
  const [, start] = useTransition();

  function change(next: Partial<OwnSharing>) {
    const previous = settings;
    setSettings({ ...settings, ...next });
    setFailed(false);
    start(async () => {
      if (await saveSharing(next)) return;
      setSettings(previous);
      setFailed(true);
    });
  }

  return (
    <section aria-labelledby={`${id}-heading`} className={card}>
      <h2 id={`${id}-heading`} className="type-heading text-text">
        {t('heading')}
      </h2>
      <div className="flex flex-col gap-2">
        <p id={`${id}-default`} className="type-label text-text">
          {t('defaultLabel')}
        </p>
        <div
          role="group"
          aria-labelledby={`${id}-default`}
          className="inline-flex self-start rounded-pill border-(length:--border-ink) border-border bg-surface p-1"
        >
          {shareableVisibilities.map((visibility) => (
            <button
              key={visibility}
              type="button"
              aria-pressed={settings.defaultVisibility === visibility}
              onClick={() => settings.defaultVisibility !== visibility && change({ defaultVisibility: visibility })}
              className={`min-h-[2.5rem] rounded-pill px-4 type-label ${settings.defaultVisibility === visibility ? 'bg-inverse text-on-inverse' : 'text-text'}`}
            >
              {tVisibility(visibility)}
            </button>
          ))}
        </div>
        <p className="type-small text-text-muted">{t('defaultNote')}</p>
      </div>
      <div className="flex flex-col gap-1">
        <label className="flex min-h-[2.75rem] items-center gap-3 type-body text-text">
          <input
            type="checkbox"
            role="switch"
            checked={settings.helpsFriendRecommendations}
            onChange={(event) => change({ helpsFriendRecommendations: event.target.checked })}
            aria-describedby={`${id}-helps`}
            className="size-5 shrink-0 accent-accent"
          />
          {t('helps')}
        </label>
        <p id={`${id}-helps`} className="type-small text-text-muted">
          {t('helpsNote')}
        </p>
      </div>
      <p className="type-small text-text-muted">{t('rest')}</p>
      {failed && (
        <p role="alert" className="type-small text-danger">
          {t('failed')}
        </p>
      )}
    </section>
  );
}
