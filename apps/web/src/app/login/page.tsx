import { getTranslations } from 'next-intl/server';

import { Button } from '@/components/button';
import { BarePage } from '@/components/page-frame';
import { SceneHeader } from '@/components/scene-header';
import { signInWithGoogle } from '@/lib/auth-actions';

import { EmailSignIn } from './email-sign-in';

const errorKeys = ['start', 'callback'] as const;
type ErrorKey = (typeof errorKeys)[number];

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string; bye?: string }> }) {
  const t = await getTranslations('login');
  const { error, bye } = await searchParams;
  const errorKey = errorKeys.find((key): key is ErrorKey => key === error);

  return (
    <BarePage>
      <SceneHeader tall scene="tana" title={t('title')} subtitle={t('intro')} />
      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6">
        <p className="type-body text-text">{t('body')}</p>
        {bye && !errorKey && (
          <p role="status" className="type-body text-text">
            {t('bye')}
          </p>
        )}
        {errorKey && (
          <p role="alert" className="type-body text-danger">
            {t(`errors.${errorKey}`)}
          </p>
        )}
        <form action={signInWithGoogle}>
          <Button type="submit" className="w-full sm:w-auto">
            {t('google')}
          </Button>
        </form>
        <section aria-labelledby="email-sign-in" className="flex flex-col gap-4 ruled">
          <h2 id="email-sign-in" className="type-heading text-text">
            {t('or')}
          </h2>
          <EmailSignIn />
        </section>
      </main>
    </BarePage>
  );
}
