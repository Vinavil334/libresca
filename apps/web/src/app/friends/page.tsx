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
import { SceneHeader } from '@/components/scene-header';
import { AppShell } from '@/components/app-shell';
import { createSupabaseServerClient, currentUserId } from '@/lib/supabase/server';

import { inputClasses } from '../add/form-field';
import { answerRequest, askFriendship, leaveFriendship } from './actions';
import { Avatar } from '@/components/avatar';
import { Creature } from '@/components/creature';
import { RatingNumber } from '@/components/mushroom-rating';
import { Invites } from './invites';
import { PersonButton } from './person-button';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('friends');
  return { title: t('title') };
}

const honey = 'on-paper flex flex-col gap-3 frame-note-honey p-3';
const card = 'flex flex-col gap-4 ruled';
const tile = 'flex min-h-[4.5rem] cut-corners flex-col justify-center gap-1 bg-surface-raised p-3 hover:bg-why';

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
    <li className="relative flex flex-wrap items-center gap-3">
      <Avatar name={person.display_name} />
      <span className="flex min-w-[9rem] flex-1 flex-col">
        {href ? (
          <Link
            href={href}
            // The whole row opens the friend's Tana.
            className="type-body-strong wrap-break-word text-link underline decoration-2 underline-offset-4 after:absolute after:inset-[0]"
          >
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
 * The Bosco (F2.1; SCHERMATE_BOSCO.md): who is waiting for an answer first, then the ways
 * to the loans and the lucciole, the friends and what they read. Inviting and looking for
 * people close the page, or open it while there are no friends yet.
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
      <SceneHeader scene="bosco" title={t('title')} subtitle={t('subtitle', { count: bosco?.friends.length ?? 0 })} />
      <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 pt-6 pb-8 sm:px-6">
        {joined && (
          <p role="status" className="type-body-strong text-success">
            {t('joined')}
          </p>
        )}
        {loanGroups && loanGroups.lent.requests.length > 0 && (
          <div className={honey}>
            <p className="type-body-strong">{t('loans.knocking', { count: loanGroups.lent.requests.length })}</p>
            <ButtonLink href="/loans" className="self-start">
              {t('loans.answer')}
            </ButtonLink>
          </div>
        )}
        <nav aria-label={t('places')} className="grid grid-cols-2 gap-3">
          <Link href="/loans" className={tile}>
            <span className="type-title-s text-text">{t('loans.heading')}</span>
            {loanGroups && (
              <span className="type-small text-text-muted">
                {t('loans.summary', {
                  lent: loanGroups.lent.toHandOver.length + loanGroups.lent.travelling.length,
                  borrowed: loanGroups.borrowed.toPickUp.length + loanGroups.borrowed.withYou.length,
                })}
              </span>
            )}
          </Link>
          <Link href="/notifications" className={tile}>
            <span className="flex items-center gap-2 type-title-s text-text">
              {t('firefliesHeading')}
              <Creature name="firefly" alive={fireflies > 0} className="-my-1 w-[1.5rem]" />
            </span>
            <span className="type-small text-text-muted">{t('fireflies', { count: fireflies })}</span>
          </Link>
        </nav>
        {!bosco || !invites ? (
          <p role="alert" className="type-body text-danger">
            {t('error')}
          </p>
        ) : (
          <>
            {bosco.incoming.length > 0 && (
              <section aria-labelledby="knocking-heading" className={honey}>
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
                      <PersonButton action={answerRequest.bind(null, person.id, true)} label={t('knocking.accept')} />
                      <PersonButton
                        action={answerRequest.bind(null, person.id, false)}
                        label={t('knocking.notNow')}
                        variant="secondary"
                      />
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

            {bosco.friends.length > 0 && (
              <section aria-labelledby="list-heading" className={card}>
                <div className="flex flex-wrap items-center justify-between gap-x-4">
                  <h2 id="list-heading" className="type-heading text-text">
                    {t('list.heading')}
                  </h2>
                  <a
                    href="#invites-heading"
                    className="inline-flex min-h-[2.75rem] items-center type-label text-link underline decoration-2 underline-offset-4"
                  >
                    {t('list.more')}
                  </a>
                </div>
                <ul className="flex flex-col gap-4">
                  {bosco.friends.map((person) => (
                    <Person
                      key={person.id}
                      person={person}
                      href={`/friends/${person.id}`}
                      detail={books ? t('list.books', { count: books.get(person.id) ?? 0 }) : undefined}
                    />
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
                  <ul className="flex flex-col divide-y-2 divide-dotted divide-rule">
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

            <Invites invites={invites} />

            <section aria-labelledby="search-heading" className={card}>
              <h2 id="search-heading" className="type-heading text-text">
                {t('search.heading')}
              </h2>
              <form
                method="get"
                action="/friends#search-heading"
                role="search"
                className="flex flex-wrap items-end gap-3"
              >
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
                          <PersonButton
                            action={askFriendship.bind(null, person.id)}
                            label={person.relation === 'asks_you' ? t('knocking.accept') : t('search.ask')}
                            variant="secondary"
                          />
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
                      <PersonButton
                        action={leaveFriendship.bind(null, person.id)}
                        label={t('outgoing.withdraw')}
                        variant="quiet"
                      />
                    </Person>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}
      </main>
    </AppShell>
  );
}
