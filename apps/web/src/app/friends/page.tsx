import {
  type FriendProfile,
  countFriendBooks,
  countNewNotifications,
  listBoscoFeed,
  listLoans,
  listMutualFriendCounts,
  listOpenInvites,
  listOwnFriends,
  searchProfiles,
} from '@libresca/data';
import type { Metadata } from 'next';
import { bookHref, groupLoans } from '@libresca/domain';
import { getFormatter, getTranslations } from 'next-intl/server';
import Link from 'next/link';

import { Button, ButtonLink } from '@/components/button';
import { CanopyHeader } from '@/components/canopy-header';
import { AppShell } from '@/components/app-shell';
import { createSupabaseServerClient, currentUserId } from '@/lib/supabase/server';

import { inputClasses } from '../add/form-field';
import { answerRequest, askFriendship, leaveFriendship } from './actions';
import { Avatar } from '@/components/avatar';
import { RatingNumber } from '@/components/mushroom-rating';
import { Invites } from './invites';
import { RemoveFriend } from './remove-friend';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('friends');
  return { title: t('title') };
}

const frame = 'flex flex-col gap-3 rounded-card border-(length:--border-ink) border-border p-4';
const card = `${frame} bg-surface-raised`;

/** A person: avatar, name and @handle; `href` links the name, `children` holds the actions on the right. */
function Person({
  person,
  detail,
  href,
  children,
}: {
  person: FriendProfile;
  detail?: string;
  href?: string;
  children?: React.ReactNode;
}) {
  return (
    <li className="flex flex-wrap items-center gap-3">
      <Avatar name={person.display_name} />
      <span className="flex min-w-[0] flex-1 flex-col">
        {href ? (
          <Link href={href} className="type-body-strong wrap-break-word text-link underline underline-offset-4">
            {person.display_name}
          </Link>
        ) : (
          <span className="type-body-strong wrap-break-word text-text">{person.display_name}</span>
        )}
        {(person.handle || detail) && (
          <span className="type-small text-text-muted">
            {[person.handle && `@${person.handle}`, detail].filter(Boolean).join(' · ')}
          </span>
        )}
      </span>
      {children}
    </li>
  );
}

/**
 * The Bosco, first slice (F2.1; SCHERMATE_BOSCO.md, "Amici"): who knocks first, then
 * the invites, the search for people already in the app and the friends. The feed, the
 * loans and the friends' Tane arrive with F2.3-F2.8.
 */
export default async function FriendsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; joined?: string }>;
}) {
  const t = await getTranslations('friends');
  const format = await getFormatter();
  const { q, joined } = await searchParams;
  const query = (q ?? '').trim().slice(0, 80);
  const client = await createSupabaseServerClient();
  const userId = await currentUserId(client);
  const [bosco, invites, found, books, mutual, loans, fireflies, feed] = await Promise.all([
    userId ? listOwnFriends(client, userId) : null,
    listOpenInvites(client),
    query.length >= 2 ? searchProfiles(client, query) : null,
    countFriendBooks(client),
    listMutualFriendCounts(client),
    listLoans(client),
    countNewNotifications(client),
    listBoscoFeed(client),
  ]);
  const loanGroups = loans && userId ? groupLoans(loans, userId) : null;

  return (
    <AppShell>
      <CanopyHeader title={t('title')} subtitle={t('subtitle', { count: bosco?.friends.length ?? 0 })} />
      <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 pt-6 pb-8 sm:px-6">
        <Link
          href="/notifications"
          className="inline-flex min-h-[2.75rem] items-center gap-2 self-end rounded-pill border-(length:--border-ink) border-border bg-surface-raised px-3 type-label text-text"
        >
          <span
            aria-hidden
            className={`size-[0.75rem] rounded-pill border-(length:--border-ink) border-border ${fireflies > 0 ? 'bg-honey' : 'bg-surface'}`}
          />
          {t('fireflies', { count: fireflies })}
        </Link>
        {joined && (
          <p role="status" className="type-body-strong text-success">
            {t('joined')}
          </p>
        )}
        {loanGroups && loanGroups.lent.requests.length > 0 && (
          <div className={`${frame} bg-honey text-on-honey`}>
            <p className="type-body-strong">{t('loans.knocking', { count: loanGroups.lent.requests.length })}</p>
            <ButtonLink href="/loans" className="self-start">
              {t('loans.answer')}
            </ButtonLink>
          </div>
        )}
        {loanGroups && (
          <section aria-labelledby="loans-heading" className={card}>
            <h2 id="loans-heading" className="type-heading text-text">
              {t('loans.heading')}
            </h2>
            <p className="type-body text-text">
              {t('loans.summary', {
                lent: loanGroups.lent.toHandOver.length + loanGroups.lent.travelling.length,
                borrowed: loanGroups.borrowed.toPickUp.length + loanGroups.borrowed.withYou.length,
              })}
            </p>
            <ButtonLink href="/loans" variant="secondary" className="self-start">
              {t('loans.open')}
            </ButtonLink>
          </section>
        )}
        {!bosco || !invites ? (
          <p role="alert" className="type-body text-danger">
            {t('error')}
          </p>
        ) : (
          <>
            {bosco.incoming.length > 0 && (
              <section aria-labelledby="knocking-heading" className={`${frame} bg-honey text-on-honey`}>
                <h2 id="knocking-heading" className="type-heading">
                  {t('knocking.heading')}
                </h2>
                <ul className="flex flex-col gap-4">
                  {bosco.incoming.map((person) => (
                    <Person
                      key={person.id}
                      person={person}
                      detail={mutual.get(person.id) ? t('mutual', { count: mutual.get(person.id) ?? 0 }) : undefined}
                    >
                      <form action={answerRequest.bind(null, person.id, true)}>
                        <Button type="submit">{t('knocking.accept')}</Button>
                      </form>
                      <form action={answerRequest.bind(null, person.id, false)}>
                        <Button type="submit" variant="secondary">
                          {t('knocking.notNow')}
                        </Button>
                      </form>
                    </Person>
                  ))}
                </ul>
              </section>
            )}

            {bosco.friends.length === 0 && bosco.incoming.length === 0 && (
              <section className="flex flex-col gap-2">
                <h2 className="type-title text-text">{t('empty.title')}</h2>
                <p className="type-body text-text">{t('empty.body')}</p>
              </section>
            )}

            <Invites invites={invites} />

            <section aria-labelledby="search-heading" className={card}>
              <h2 id="search-heading" className="type-heading text-text">
                {t('search.heading')}
              </h2>
              <form method="get" action="/friends" role="search" className="flex flex-wrap items-end gap-3">
                <label className="flex min-w-[12rem] flex-1 flex-col gap-1">
                  <span className="type-label text-text">{t('search.label')}</span>
                  <input
                    name="q"
                    type="search"
                    defaultValue={query}
                    placeholder={t('search.placeholder')}
                    autoComplete="off"
                    maxLength={80}
                    className={inputClasses}
                  />
                </label>
                <Button type="submit" variant="secondary">
                  {t('search.submit')}
                </Button>
              </form>
              <p className="type-small text-text-muted">{t('search.note')}</p>
              {found &&
                (found.length === 0 ? (
                  <p role="status" className="type-body text-text">
                    {t('search.none')}
                  </p>
                ) : (
                  <ul className="flex flex-col gap-4" aria-label={t('search.heading')}>
                    {found.map((person) => (
                      <Person key={person.id} person={person}>
                        {person.relation === 'none' || person.relation === 'asks_you' ? (
                          <form action={askFriendship.bind(null, person.id)}>
                            <Button type="submit" variant="secondary">
                              {person.relation === 'asks_you' ? t('knocking.accept') : t('search.ask')}
                            </Button>
                          </form>
                        ) : (
                          <span className="type-small text-text-muted">
                            {t(person.relation === 'friend' ? 'search.friend' : 'search.requested')}
                          </span>
                        )}
                      </Person>
                    ))}
                  </ul>
                ))}
            </section>

            {bosco.outgoing.length > 0 && (
              <section aria-labelledby="outgoing-heading" className={card}>
                <h2 id="outgoing-heading" className="type-heading text-text">
                  {t('outgoing.heading')}
                </h2>
                <ul className="flex flex-col gap-4">
                  {bosco.outgoing.map((person) => (
                    <Person key={person.id} person={person}>
                      <form action={leaveFriendship.bind(null, person.id)}>
                        <Button type="submit" variant="quiet">
                          {t('outgoing.withdraw')}
                        </Button>
                      </form>
                    </Person>
                  ))}
                </ul>
              </section>
            )}

            {bosco.friends.length > 0 && (
              <section aria-labelledby="list-heading" className={card}>
                <h2 id="list-heading" className="type-heading text-text">
                  {t('list.heading')}
                </h2>
                <ul className="flex flex-col gap-4">
                  {bosco.friends.map((person) => (
                    <Person
                      key={person.id}
                      person={person}
                      href={`/friends/${person.id}`}
                      detail={books ? t('list.books', { count: books.get(person.id) ?? 0 }) : undefined}
                    >
                      <RemoveFriend id={person.id} name={person.display_name} />
                    </Person>
                  ))}
                </ul>
              </section>
            )}

            {bosco.friends.length > 0 && feed && (
              <section aria-labelledby="feed-heading" className="flex flex-col gap-3">
                <h2 id="feed-heading" className="type-heading text-text">
                  {t('feed.heading')}
                </h2>
                {feed.length === 0 ? (
                  <p className="type-body text-text-muted">{t('feed.empty')}</p>
                ) : (
                  <ul className="flex flex-col divide-y divide-border">
                    {feed.map((item) => (
                      <li key={item.readingId}>
                        <Link
                          href={bookHref(item.workId, 'bosco_feed')}
                          className="flex items-start gap-3 py-3 text-text"
                        >
                          <Avatar name={item.userName} />
                          <span className="flex min-w-[0] flex-1 flex-col gap-1">
                            <span className="type-body wrap-break-word">
                              {t(`feed.${item.status}`, { name: item.userName, title: item.title })}
                            </span>
                            <span className="flex flex-wrap items-center gap-x-3 type-small text-text-muted">
                              {item.status === 'read' && item.ratingQuarter !== null && (
                                <RatingNumber ratingQuarter={item.ratingQuarter} />
                              )}
                              <time dateTime={item.happenedAt}>{format.relativeTime(new Date(item.happenedAt))}</time>
                            </span>
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )}
          </>
        )}
      </main>
    </AppShell>
  );
}
