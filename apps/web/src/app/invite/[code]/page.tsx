import { getInvitePreview } from '@libresca/data';
import { isInviteCode } from '@libresca/domain';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { Button, ButtonLink } from '@/components/button';
import { CanopyHeader } from '@/components/canopy-header';
import { MousePlaceholder } from '@/components/mouse-placeholder';
import { signInWithGoogle } from '@/lib/auth-actions';
import { createSupabaseServerClient, currentUserId } from '@/lib/supabase/server';

import { JoinButton } from './join-button';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('invite');
  return { title: t('title') };
}

/**
 * The invite page (F2.1, SCHERMATE_BOSCO.md "Invito"): open to everyone. A visitor signs
 * in with Google and comes back here; a signed-in account, waiting or active, joins.
 */
export default async function InvitePage({ params }: { params: Promise<{ code: string }> }) {
  const t = await getTranslations('invite');
  const { code } = await params;
  const client = await createSupabaseServerClient();
  const [preview, userId] = await Promise.all([
    isInviteCode(code) ? getInvitePreview(client, code) : null,
    currentUserId(client),
  ]);
  const state = preview?.state ?? 'unknown';

  return (
    <div className="flex min-h-dvh flex-col">
      <CanopyHeader title={t('title')} subtitle={t('subtitle')} />
      <main className="mx-auto flex w-full max-w-xl flex-col gap-6 px-4 pt-6 pb-8 sm:px-6">
        <MousePlaceholder className="w-[8rem] self-center" />
        {state === 'valid' && preview?.inviterName && preview.expiresAt ? (
          <>
            <section className="flex flex-col gap-3 rounded-card border-(length:--border-ink) border-dashed border-border bg-ticket p-4">
              <h2 className="type-title text-text">{t('ticket', { name: preview.inviterName })}</h2>
              <p className="type-body text-text">{t('about')}</p>
              <p className="type-body-strong text-text">{t('friends', { name: preview.inviterName })}</p>
            </section>
            {userId ? (
              <JoinButton code={code} inviterName={preview.inviterName} />
            ) : (
              <form action={signInWithGoogle}>
                <input type="hidden" name="invite" value={code} />
                <Button type="submit" className="w-full sm:w-auto">
                  {t('google')}
                </Button>
              </form>
            )}
            <p className="type-small text-text-muted">{t('until', { date: new Date(preview.expiresAt) })}</p>
            <p className="type-small text-text-muted">{t('privacy')}</p>
          </>
        ) : (
          <>
            <p role="alert" className="type-body text-text">
              {t(`states.${state === 'valid' ? 'unknown' : state}`)}
            </p>
            {userId && (
              <ButtonLink href="/" variant="secondary" className="self-start">
                {t('home')}
              </ButtonLink>
            )}
          </>
        )}
      </main>
    </div>
  );
}
