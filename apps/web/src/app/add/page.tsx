import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import Link from 'next/link';

import { BackIcon } from '@/components/icons';
import { BarePage } from '@/components/page-frame';
import { SceneHeader } from '@/components/scene-header';

import { AddBook } from './add-book';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('add');
  return { title: t('title') };
}

export default async function AddPage({ searchParams }: { searchParams: Promise<{ scan?: string; q?: string }> }) {
  const t = await getTranslations('add');
  const { scan, q } = await searchParams;
  return (
    <BarePage>
      <SceneHeader scene="add" title={t('title')} />
      <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 pt-5 pb-8 sm:px-6">
        <Link href="/" className="inline-flex min-h-[2.75rem] items-center gap-1 self-start type-label text-link">
          <BackIcon />
          {t('back')}
        </Link>
        <p className="type-body text-text-muted">{t('intro')}</p>
        <AddBook startScanning={scan === '1'} initialQuery={q?.slice(0, 200)} />
      </main>
    </BarePage>
  );
}
