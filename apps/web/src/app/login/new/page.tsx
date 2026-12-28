import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { BarePage } from '@/components/page-frame';
import { SceneHeader } from '@/components/scene-header';

import { SignUpForm } from './sign-up-form';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('login.signUp');
  return { title: t('title') };
}

/** Signing up with email and password (F2.12). */
export default async function SignUpPage() {
  const t = await getTranslations('login.signUp');

  return (
    <BarePage>
      <SceneHeader scene="tana" title={t('title')} subtitle={t('subtitle')} />
      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6">
        <SignUpForm />
      </main>
    </BarePage>
  );
}
