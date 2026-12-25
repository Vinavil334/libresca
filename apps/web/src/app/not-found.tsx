import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { ButtonLink } from '@/components/button';
import { BarePage } from '@/components/page-frame';
import { SceneHeader } from '@/components/scene-header';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('notFound');
  return { title: t('title') };
}

/** An address that leads nowhere: a book or a friend that is not there, or an old link. */
export default async function NotFound() {
  const t = await getTranslations('notFound');
  return (
    <BarePage>
      <SceneHeader scene="book" title={t('title')} />
      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col items-start gap-5 px-4 py-6 sm:px-6">
        <p className="type-body text-text">{t('body')}</p>
        <div className="flex flex-wrap gap-3">
          <ButtonLink href="/">{t('home')}</ButtonLink>
          <ButtonLink href="/add" variant="secondary">
            {t('search')}
          </ButtonLink>
        </div>
      </main>
    </BarePage>
  );
}
