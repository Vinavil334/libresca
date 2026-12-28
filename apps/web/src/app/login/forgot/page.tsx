import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { BarePage } from '@/components/page-frame';
import { SceneHeader } from '@/components/scene-header';

import { ForgotForm } from './forgot-form';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('login.forgot');
  return { title: t('title') };
}

/** "Password dimenticata?" (F2.12), also the way to add a password to a Google account. */
export default async function ForgotPage() {
  const t = await getTranslations('login.forgot');

  return (
    <BarePage>
      <SceneHeader scene="tana" title={t('title')} subtitle={t('subtitle')} />
      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6">
        <ForgotForm />
      </main>
    </BarePage>
  );
}
