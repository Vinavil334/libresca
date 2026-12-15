import { getFriendTana, listFriendWishes, listOwnTana } from '@libresca/data';
import { compareTanas, editionCoverUrl } from '@libresca/domain';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';

import { CanopyHeader } from '@/components/canopy-header';
import { BackIcon } from '@/components/icons';
import { AppShell } from '@/components/app-shell';
import { supabaseEnv } from '@/lib/supabase/env';
import { createSupabaseServerClient, currentUserId } from '@/lib/supabase/server';

import { FriendTana } from './friend-tana';
import { WishList } from './wish-list';

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ side?: string }> };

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
 * answers "not found", like an id that does not exist. "I suoi desideri" and "Idee regalo"
 * arrived with F2.7.
 */
export default async function FriendTanaPage({ params, searchParams }: Props) {
  const t = await getTranslations('friendTana');
  const friendId = (await params).id;
  const side = (await searchParams).side === 'wishes' ? 'wishes' : 'tana';
  const found = await load(friendId);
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
  const wishes = side === 'wishes' ? await listFriendWishes(await createSupabaseServerClient(), friendId) : null;
  const tab = (value: 'tana' | 'wishes', label: string) => (
    <Link
      href={value === 'tana' ? `/friends/${friendId}` : `/friends/${friendId}?side=wishes`}
      aria-current={side === value ? 'page' : undefined}
      className={`inline-flex min-h-[2.5rem] items-center rounded-pill px-4 type-label ${side === value ? 'bg-inverse text-on-inverse' : 'text-text'}`}
    >
      {label}
    </Link>
  );

  return (
    <AppShell>
      <CanopyHeader
        title={t('title', { name })}
        subtitle={t('subtitle', { count: books.length, since: new Date(found.since) })}
      />
      <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 pb-8 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {back}
          <Link
            href={`/friends/${friendId}/gifts`}
            className="inline-flex min-h-[2.75rem] items-center type-label text-link underline underline-offset-4"
          >
            {t('gifts')}
          </Link>
        </div>
        {found.readByBoth > 0 && (
          <p className="rounded-card border-(length:--border-ink) border-border bg-why p-4 type-body text-text">
            {t('inCommon', { count: found.readByBoth })}
          </p>
        )}
        <nav
          aria-label={t('sides.label', { name })}
          className="inline-flex self-start rounded-pill border-(length:--border-ink) border-border bg-surface-raised p-1"
        >
          {tab('tana', t('sides.tana'))}
          {tab('wishes', t('sides.wishes'))}
        </nav>
        {side === 'wishes' ? (
          wishes === null ? (
            <p role="alert" className="type-body text-danger">
              {t('error')}
            </p>
          ) : wishes.length > 0 ? (
            <WishList wishes={wishes} from="friend_tana" />
          ) : (
            <p className="type-body text-text">{t('wishesEmpty', { name })}</p>
          )
        ) : books.length > 0 ? (
          <FriendTana name={name} books={books} />
        ) : (
          <p className="type-body text-text">{t('empty', { name })}</p>
        )}
        <p className="type-small text-text-muted">{t('onlyShared', { name })}</p>
      </main>
    </AppShell>
  );
}
