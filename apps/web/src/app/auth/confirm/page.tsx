import { emailLinkTypes } from '@libresca/data';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { BarePage } from '@/components/page-frame';
import { SceneHeader } from '@/components/scene-header';

import { ConfirmButton, ConfirmWayOut } from './confirm-button';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('login.confirm');
  // The address holds the one-time token: it must not travel to other sites.
  return { title: t('email.title'), referrer: 'no-referrer' };
}

/**
 * Where the links of the emails land (`supabase/templates/`). The link works once, and mail
 * scanners open links on their own: only the button uses it, never the visit.
 */
export default async function ConfirmPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string | string[]; token_hash?: string | string[] }>;
}) {
  const t = await getTranslations('login.confirm');
  const { type: askedType, token_hash: tokenHash } = await searchParams;
  const type = emailLinkTypes.find((known) => known === askedType) ?? 'email';
  const valid = type === askedType && typeof tokenHash === 'string' && tokenHash !== '';

  return (
    <BarePage>
      <SceneHeader scene="tana" title={t(`${type}.title`)} />
      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6">
        {valid ? (
          <>
            <p className="type-body text-text">{t(`${type}.body`)}</p>
            <ConfirmButton type={type} tokenHash={tokenHash} />
          </>
        ) : (
          <>
            <p role="alert" className="type-body text-text">
              {t('broken')}
            </p>
            <ConfirmWayOut type={type} />
          </>
        )}
      </main>
    </BarePage>
  );
}
