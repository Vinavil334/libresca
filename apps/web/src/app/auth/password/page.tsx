import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { redirect } from 'next/navigation';

import { BarePage } from '@/components/page-frame';
import { SceneHeader } from '@/components/scene-header';
import { createSupabaseServerClient } from '@/lib/supabase/server';

import { NewPasswordForm } from './new-password-form';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('login.newPassword');
  return { title: t('title') };
}

/** Choosing a new password, right after the link of the email. Without a session there is nothing to change. */
export default async function NewPasswordPage() {
  const t = await getTranslations('login.newPassword');

  const { data } = await (await createSupabaseServerClient()).auth.getClaims();
  if (!data) redirect('/login/forgot');

  return (
    <BarePage>
      <SceneHeader scene="tana" title={t('title')} subtitle={t('subtitle')} />
      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6">
        <NewPasswordForm email={data.claims.email ?? ''} />
      </main>
    </BarePage>
  );
}
