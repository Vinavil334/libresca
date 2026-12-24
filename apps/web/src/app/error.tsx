'use client';

import { useTranslations } from 'next-intl';
import { useEffect } from 'react';

import { Button, ButtonLink } from '@/components/button';
import { BarePage } from '@/components/page-frame';
import { SceneHeader } from '@/components/scene-header';

/** What replaces a page that broke, with a way to open it again without leaving the app. */
export default function PageError({ error, retry }: { error: unknown; retry: () => void }) {
  const t = useTranslations('failure');
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <BarePage>
      <SceneHeader scene="book" title={t('title')} />
      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col items-start gap-5 px-4 py-6 sm:px-6">
        <p role="alert" className="type-body text-text">
          {t('body')}
        </p>
        <div className="flex flex-wrap gap-3">
          <Button type="button" onClick={retry}>
            {t('retry')}
          </Button>
          <ButtonLink href="/" variant="secondary">
            {t('home')}
          </ButtonLink>
        </div>
      </main>
    </BarePage>
  );
}
