'use client';

import type { Invite } from '@libresca/data';
import { invitePath } from '@libresca/domain';
import { useTranslations } from 'next-intl';
import { useState, useTransition } from 'react';

import { Button } from '@/components/button';
import { attempt } from '@/lib/attempt';

import { createOwnInvite, withdrawInvite } from './actions';

/**
 * "Invita qualcuno nel Bosco": creates an invite and lists the open ones with "Copia il
 * link". Where the browser can share (phones), sharing opens the system sheet instead.
 */
export function Invites({ invites }: { invites: Invite[] }) {
  const t = useTranslations('friends.invites');
  const [error, setError] = useState<'tooMany' | 'failed' | 'withdrawFailed' | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [byHand, setByHand] = useState<{ code: string; url: string } | null>(null);
  const [pending, start] = useTransition();

  async function copy(code: string) {
    const url = new URL(invitePath(code), window.location.origin).toString();
    try {
      if (navigator.share && window.matchMedia('(pointer: coarse)').matches) {
        await navigator.share({ title: t('share'), url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setCopied(code);
    } catch (cause) {
      // Closing the share sheet is a choice; anything else leaves the whole link to copy by hand.
      if (!(cause instanceof DOMException && cause.name === 'AbortError')) setByHand({ code, url });
    }
  }

  return (
    <section aria-labelledby="invites-heading" className="flex flex-col gap-3 on-paper frame-note p-3">
      <h2 id="invites-heading" className="type-heading text-text">
        {t('heading')}
      </h2>
      <p className="type-body text-text">{t('intro')}</p>
      <Button
        type="button"
        className="self-start"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const result = await attempt(createOwnInvite(), { ok: false, reason: 'failed' });
            setError(result.ok ? null : result.reason === 'too_many' ? 'tooMany' : 'failed');
          })
        }
      >
        {t('create')}
      </Button>
      {error && (
        <p role="alert" className="type-body text-danger">
          {t(error)}
        </p>
      )}
      {invites.length > 0 && (
        <>
          <h3 className="type-label text-text">{t('open')}</h3>
          <ul className="flex flex-col gap-3">
            {invites.map((invite) => (
              <li key={invite.code} className="flex flex-col gap-2 cut-corners bg-surface-raised p-3">
                <code className="type-small break-all text-text">
                  {byHand?.code === invite.code ? byHand.url : invitePath(invite.code)}
                </code>
                {byHand?.code === invite.code && (
                  <span role="status" className="type-small text-text">
                    {t('byHand')}
                  </span>
                )}
                <span className="type-small text-text-muted">{t('until', { date: new Date(invite.expires_at) })}</span>
                <div className="flex flex-wrap items-center gap-3">
                  <Button type="button" variant="secondary" onClick={() => void copy(invite.code)}>
                    {t('copy')}
                  </Button>
                  <Button
                    type="button"
                    variant="quiet"
                    disabled={pending}
                    onClick={() =>
                      start(async () =>
                        setError((await attempt(withdrawInvite(invite.code), false)) ? null : 'withdrawFailed'),
                      )
                    }
                  >
                    {t('withdraw')}
                  </Button>
                  {copied === invite.code && (
                    <span role="status" className="type-small text-success">
                      {t('copied')}
                    </span>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
