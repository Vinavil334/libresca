import { getOwnProfile } from '@libresca/data';
import { getTranslations } from 'next-intl/server';

import { Button } from '@/components/button';
import { BarePage } from '@/components/page-frame';
import { SceneHeader } from '@/components/scene-header';
import { signOut } from '@/lib/auth-actions';
import { createSupabaseServerClient, currentUserId } from '@/lib/supabase/server';

/** For accounts that are signed in but not active. The proxy keeps everyone else out. */
export default async function WaitingPage() {
  const t = await getTranslations('waiting');
  const tAuth = await getTranslations('auth');
  const supabase = await createSupabaseServerClient();
  const userId = await currentUserId(supabase);
  const profile = userId ? await getOwnProfile(supabase, userId) : null;
  const state = profile?.status === 'suspended' ? 'suspended' : 'pending';

  return (
    <BarePage>
      <SceneHeader scene="loans" title={t(`${state}.title`)} />
      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6">
        <p className="type-body text-text">{t(`${state}.body`)}</p>
        {profile && <p className="type-small text-text-muted">{t('signedInAs', { name: profile.display_name })}</p>}
        <form action={signOut}>
          <Button type="submit" variant="quiet">
            {tAuth('signOut')}
          </Button>
        </form>
      </main>
    </BarePage>
  );
}
