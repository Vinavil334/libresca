import { getOwnProfile, getOwnSharing } from '@libresca/data';
import { suggestHandle } from '@libresca/domain';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { Button, ButtonLink } from '@/components/button';
import { SceneHeader } from '@/components/scene-header';
import { AppShell } from '@/components/app-shell';
import { signOut } from '@/lib/auth-actions';
import { createSupabaseServerClient, currentUserId } from '@/lib/supabase/server';

import { DeleteAccount } from './delete-account';
import { ExportData } from './export-data';
import { FindCovers } from './find-covers';
import { HandleForm } from './handle-form';
import { SharingSettings } from './sharing-settings';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('me');
  return { title: t('title') };
}

/** "Tu": the account, who sees what, the library tools and the way out. */
export default async function MePage() {
  const t = await getTranslations('me');
  const tAuth = await getTranslations('auth');
  const supabase = await createSupabaseServerClient();
  const userId = await currentUserId(supabase);
  const [profile, sharing] = userId
    ? await Promise.all([getOwnProfile(supabase, userId), getOwnSharing(supabase, userId)])
    : [null, null];

  return (
    <AppShell>
      <SceneHeader scene="me" title={t('title')} subtitle={t('subtitle')} />
      <main className="mx-auto flex w-full max-w-xl flex-col gap-6 px-4 pt-6 pb-8 sm:px-6">
        {profile && (
          <p className="type-title wrap-break-word text-text">{t('greeting', { name: profile.display_name })}</p>
        )}
        {profile && <HandleForm handle={profile.handle} suggestion={suggestHandle(profile.display_name)} />}
        {sharing && <SharingSettings initial={sharing} />}
        <section aria-labelledby="import-heading" className="flex flex-col gap-3 ruled">
          <h2 id="import-heading" className="type-heading text-text">
            {t('importHeading')}
          </h2>
          <p className="type-body text-text-muted">{t('importIntro')}</p>
          <ButtonLink href="/import" variant="secondary" className="self-start">
            {t('import')}
          </ButtonLink>
        </section>
        <FindCovers />
        <ExportData />
        <section aria-labelledby="account-heading" className="flex flex-col gap-3 ruled">
          <h2 id="account-heading" className="type-heading text-text">
            {t('deleteAccount.heading')}
          </h2>
          <form action={signOut}>
            <Button type="submit" variant="secondary">
              {tAuth('signOut')}
            </Button>
          </form>
          <DeleteAccount />
        </section>
      </main>
    </AppShell>
  );
}
