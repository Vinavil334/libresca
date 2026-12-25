import { type Notification, listNotifications } from '@libresca/data';
import { localDate, monthsBetween, notificationTarget, splitNotifications } from '@libresca/domain';
import { defaultTimeZone } from '@libresca/i18n';
import type { Metadata } from 'next';
import { getFormatter, getTranslations } from 'next-intl/server';
import Link from 'next/link';

import { AppShell } from '@/components/app-shell';
import { Avatar } from '@/components/avatar';
import { buttonClasses } from '@/components/button';
import { BackLink } from '@/components/back-link';
import { SceneHeader } from '@/components/scene-header';
import { createSupabaseServerClient } from '@/lib/supabase/server';

import { MarkSeen } from './mark-seen';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('fireflies');
  return { title: t('title') };
}

/**
 * Lucciole (F2.8; SCHERMATE_BOSCO.md): "Nuove" as cards with the lucciola on the avatar
 * and the action on the right, "Prima" as plain rows. Opening the page does not mark them
 * seen: "Segna come viste" does, and answering a request does too.
 */
export default async function NotificationsPage() {
  const t = await getTranslations('fireflies');
  const tNav = await getTranslations('nav');
  const format = await getFormatter();
  const notifications = await listNotifications(await createSupabaseServerClient());
  const today = localDate(new Date(), defaultTimeZone);

  const text = (item: Notification) => {
    const name = item.actor_name ?? item.borrower_name ?? t('someone');
    const title = item.work_title ?? '';
    if (item.kind === 'loan_calm') {
      return t('kinds.loan_calm', { name, title, months: item.lent_on ? monthsBetween(item.lent_on, today) : 0 });
    }
    return t(`kinds.${item.kind}`, { name, title });
  };

  if (!notifications) {
    return (
      <AppShell>
        <SceneHeader scene="lucciole" title={t('title')} />
        <main className="mx-auto w-full max-w-xl px-4 pt-6 pb-8 sm:px-6">
          <p role="alert" className="type-body text-danger">
            {t('error')}
          </p>
        </main>
      </AppShell>
    );
  }

  const { fresh, earlier } = splitNotifications(notifications);

  return (
    <AppShell>
      <SceneHeader scene="lucciole" title={t('title')} subtitle={t('subtitle', { count: fresh.length })} />
      <main className="mx-auto flex w-full max-w-xl flex-col gap-6 px-4 pt-6 pb-8 sm:px-6">
        <BackLink href="/friends">{tNav('bosco')}</BackLink>
        {notifications.length === 0 && <p className="type-body text-text">{t('empty')}</p>}
        {fresh.length > 0 && (
          <section aria-labelledby="fresh-heading" className="flex flex-col gap-3">
            <h2 id="fresh-heading" className="type-heading text-text">
              {t('fresh')}
            </h2>
            <ul className="flex flex-col gap-3">
              {fresh.map((item) => {
                const target = notificationTarget(item);
                return (
                  <li key={item.id} className="flex items-center gap-3 ruled text-text">
                    <span className="relative">
                      <Avatar name={item.actor_name ?? item.borrower_name ?? '?'} />
                      <span aria-hidden className="absolute -top-1 -right-1 size-3 border-2 border-border bg-honey" />
                    </span>
                    <div className="flex min-w-[0] flex-1 flex-col gap-1">
                      <p className="type-body wrap-break-word">{text(item)}</p>
                      <time dateTime={item.created_at} className="type-small text-text-muted">
                        {format.relativeTime(new Date(item.created_at))}
                      </time>
                    </div>
                    <Link
                      href={target.href}
                      className={buttonClasses(target.action === 'reply' ? 'primary' : 'secondary', 'shrink-0')}
                    >
                      {t(target.action)}
                    </Link>
                  </li>
                );
              })}
            </ul>
            <MarkSeen />
          </section>
        )}
        {earlier.length > 0 && (
          <section aria-labelledby="earlier-heading" className="flex flex-col gap-3">
            <h2 id="earlier-heading" className="type-heading text-text">
              {t('earlier')}
            </h2>
            <ul className="flex flex-col divide-y-2 divide-dotted divide-rule">
              {earlier.map((item) => (
                <li key={item.id} className="py-3">
                  <Link href={notificationTarget(item).href} className="flex flex-col gap-1 text-text">
                    <span className="type-body wrap-break-word">{text(item)}</span>
                    <time dateTime={item.created_at} className="type-small text-text-muted">
                      {format.relativeTime(new Date(item.created_at))}
                    </time>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>
    </AppShell>
  );
}
