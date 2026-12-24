import { listGiftIdeas, logRecoEvents } from '@libresca/data';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { after } from 'next/server';
import { cache } from 'react';

import { SceneHeader } from '@/components/scene-header';
import { BackIcon } from '@/components/icons';
import { AppShell } from '@/components/app-shell';
import { createSupabaseServerClient, currentUserId } from '@/lib/supabase/server';

import { WishList } from '../wish-list';

type Props = { params: Promise<{ id: string }> };

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The friend and their gift ideas; `not_friends` for a stranger, like an id that does not exist. */
const load = cache(async (friendId: string) => {
  if (!uuid.test(friendId)) return 'not_friends' as const;
  const client = await createSupabaseServerClient();
  const userId = await currentUserId(client);
  if (!userId || userId === friendId) return 'not_friends' as const;
  return listGiftIdeas(client, userId, friendId);
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getTranslations('gifts');
  const found = await load((await params).id);
  return typeof found === 'string' ? {} : { title: t('title', { name: found.name }) };
}

/**
 * "Un regalo per Sara" (F2.7; SCHERMATE_BOSCO.md): her wishes without doubles. "Potrebbe
 * piacerle", from the Micelio, arrives with F3.7. Nothing tells her someone is looking.
 */
export default async function GiftsPage({ params }: Props) {
  const t = await getTranslations('gifts');
  const friendId = (await params).id;
  const found = await load(friendId);
  if (found === 'not_friends') notFound();
  const name = found === 'failed' ? '' : found.name;
  const ideas = found === 'failed' ? null : found.ideas;
  if (ideas && ideas.length > 0) {
    const client = await createSupabaseServerClient();
    after(() =>
      logRecoEvents(
        client,
        ideas.map((idea) => ({ workId: idea.work_id, event: 'shown', surface: 'gifts' })),
      ),
    );
  }

  return (
    <AppShell>
      <SceneHeader scene="gifts" title={t('title', { name })} subtitle={t('subtitle')} />
      <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 pt-6 pb-8 sm:px-6">
        <Link
          href={`/friends/${friendId}`}
          className="inline-flex min-h-[2.75rem] items-center gap-1 self-start type-label text-link"
        >
          <BackIcon />
          {t('back', { name })}
        </Link>
        {ideas === null ? (
          <p role="alert" className="type-body text-danger">
            {t('error')}
          </p>
        ) : (
          <section aria-labelledby="wishes-heading" className="flex flex-col gap-3">
            <h2 id="wishes-heading" className="type-heading text-text">
              {t('heading')}
            </h2>
            {ideas.length > 0 ? (
              <WishList wishes={ideas} from="gifts" />
            ) : (
              <p className="type-body text-text">{t('empty', { name })}</p>
            )}
          </section>
        )}
        <p className="type-small text-text-muted">{t('rule', { name })}</p>
      </main>
    </AppShell>
  );
}
