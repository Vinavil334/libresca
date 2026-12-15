import { getFriendTana, listOwnTana } from '@libresca/data';
import { compareTanas, editionCoverUrl } from '@libresca/domain';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';

import { CanopyHeader } from '@/components/canopy-header';
import { BackIcon } from '@/components/icons';
import { AppShell } from '@/components/nav-bar';
import { supabaseEnv } from '@/lib/supabase/env';
import { createSupabaseServerClient, currentUserId } from '@/lib/supabase/server';

import { FriendTana } from './friend-tana';

type Props = { params: Promise<{ id: string }> };

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The friend's Tana, read once for the metadata and the page. */
const load = cache(async (friendId: string) => {
  if (!uuid.test(friendId)) return 'not_friends' as const;
  const client = await createSupabaseServerClient();
  const userId = await currentUserId(client);
  if (!userId || userId === friendId) return 'not_friends' as const;
  const [friendTana, own] = await Promise.all([getFriendTana(client, userId, friendId), listOwnTana(client)]);
  if (friendTana === 'not_friends' || friendTana === 'failed') return friendTana;
  return { ...friendTana, ...compareTanas(friendTana.books, own ?? []) };
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getTranslations('friendTana');
  const found = await load((await params).id);
  return typeof found === 'string' ? {} : { title: t('title', { name: found.friend.display_name }) };
}

/**
 * A friend's Tana in read only (F2.3; SCHERMATE_BOSCO.md, "Tana di un amico"): only what
 * they share with friends, next to what the caller owns and has read. A stranger's id
 * answers "not found", like an id that does not exist. Wishes arrive with F2.7.
 */
export default async function FriendTanaPage({ params }: Props) {
  const t = await getTranslations('friendTana');
  const found = await load((await params).id);
  if (found === 'not_friends') notFound();

  const back = (
    <Link href="/friends" className="inline-flex min-h-[2.75rem] items-center gap-1 self-start type-label">
      <BackIcon />
      {t('back')}
    </Link>
  );

  if (found === 'failed') {
    return (
      <AppShell>
        <CanopyHeader low>{back}</CanopyHeader>
        <main className="mx-auto w-full max-w-2xl px-4 pb-8 sm:px-6">
          <p role="alert" className="type-body text-danger">
            {t('error')}
          </p>
        </main>
      </AppShell>
    );
  }

  const { url } = supabaseEnv();
  const name = found.friend.display_name;
  const books = found.books.map((book) => ({ ...book, coverUrl: editionCoverUrl(book.coverEdition, url) }));

  return (
    <AppShell>
      <CanopyHeader
        title={t('title', { name })}
        subtitle={t('subtitle', { count: books.length, since: new Date(found.since) })}
      />
      <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 pb-8 sm:px-6">
        {back}
        {found.readByBoth > 0 && (
          <p className="rounded-card border-(length:--border-ink) border-border bg-why p-4 type-body text-text">
            {t('inCommon', { count: found.readByBoth })}
          </p>
        )}
        {books.length > 0 ? (
          <FriendTana name={name} books={books} />
        ) : (
          <p className="type-body text-text">{t('empty', { name })}</p>
        )}
        <p className="type-small text-text-muted">{t('onlyShared', { name })}</p>
      </main>
    </AppShell>
  );
}
