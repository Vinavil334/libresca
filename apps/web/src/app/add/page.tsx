import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { AppShell } from '@/components/app-shell';
import { SceneHeader } from '@/components/scene-header';

import { AddBook } from './add-book';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('add');
  return { title: t('title') };
}

/**
 * "Cerca un libro", in the middle of the bar: any book by title, author, ISBN or barcode,
 * to see who has it or to add it.
 */
export default async function AddPage({ searchParams }: { searchParams: Promise<{ scan?: string }> }) {
  const t = await getTranslations('add');
  const { scan } = await searchParams;
  return (
    <AppShell>
      <SceneHeader scene="add" title={t('title')} subtitle={t('subtitle')} />
      <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 pt-6 pb-8 sm:px-6">
        <AddBook startScanning={scan === '1'} />
      </main>
    </AppShell>
  );
}
