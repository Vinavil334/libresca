import { type MicelioRecommendation, getMicelio, listSpores, logRecoEvents } from '@libresca/data';
import { type MicelioReason, bookHref, editionCoverUrl, groupSpores, micelioModelVersion } from '@libresca/domain';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { after } from 'next/server';

import { AppShell } from '@/components/app-shell';
import { BookCover } from '@/components/book-cover';
import { buttonClasses } from '@/components/button';
import { CanopyHeader } from '@/components/canopy-header';
import { createSupabaseServerClient, currentUserId } from '@/lib/supabase/server';
import { supabaseEnv } from '@/lib/supabase/env';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('micelio');
  return { title: t('title') };
}

const card =
  'flex flex-col gap-3 rounded-card border-(length:--border-ink) border-border bg-surface-raised p-4 text-text';

/** One recommendation: the book and "Perché te lo consigliamo", with at most three reasons. */
async function RecommendationCard({
  item,
  names,
}: {
  item: MicelioRecommendation;
  names: ReadonlyMap<string, string>;
}) {
  const t = await getTranslations('micelio');
  const { url } = supabaseEnv();
  const edition = item.work.editions.find((e) => e.cover_source !== null) ?? null;
  const author = item.work.authors[0]?.name;
  const reason = (r: MicelioReason) => {
    switch (r.type) {
      case 'friend_loved':
        return t(r.similar_taste ? 'reasons.similarLoved' : 'reasons.friendLoved', {
          name: names.get(r.friend_id) ?? '',
          count: r.rating_quarter / 4,
        });
      case 'friends_loved':
        return t('reasons.friendsLoved', { count: r.count });
      case 'available_from':
        return t('reasons.available', { name: names.get(r.friend_id) ?? '' });
      case 'in_pantry':
        return t('reasons.inPantry');
    }
  };
  return (
    <li className={card}>
      <div className="flex items-start gap-3">
        <BookCover title={item.work.title} author={author} url={editionCoverUrl(edition, url)} size="small" />
        <div className="flex min-w-[0] flex-1 flex-col gap-1">
          <Link
            href={bookHref(item.workId, 'micelio')}
            className="type-title-s wrap-break-word underline underline-offset-4"
          >
            {item.work.title}
          </Link>
          {author && <p className="type-small text-text-muted">{author}</p>}
        </div>
      </div>
      <section aria-label={t('why')} className="flex flex-col gap-1 rounded-card bg-why p-3">
        <h3 className="type-label text-text">{t('why')}</h3>
        <ul className="flex list-disc flex-col gap-1 pl-5">
          {item.reasons.map((r) => (
            <li key={r.type} className="type-small text-text">
              {reason(r)}
            </li>
          ))}
        </ul>
      </section>
    </li>
  );
}

/**
 * Micelio (F3.1; SCHERMATE_BOSCO.md): the spores on top, then the M0 recommendations from
 * what friends loved, each with its reasons. Modes, "Non mi interessa" and the rare
 * mushroom come with F3.7.
 */
export default async function MicelioPage() {
  const t = await getTranslations('micelio');
  const client = await createSupabaseServerClient();
  const userId = await currentUserId(client);
  const [micelio, spores] = userId ? await Promise.all([getMicelio(client, userId), listSpores(client)]) : [null, null];

  if (!micelio || !spores || !userId) {
    return (
      <AppShell>
        <CanopyHeader title={t('title')} subtitle={t('subtitle')} />
        <main className="mx-auto w-full max-w-xl px-4 pb-8 sm:px-6">
          <p role="alert" className="type-body text-danger">
            {t('error')}
          </p>
        </main>
      </AppShell>
    );
  }

  const fresh = groupSpores(spores, userId).received.fresh.length;
  const { recommendations, names } = micelio;
  if (recommendations.length > 0) {
    after(() =>
      logRecoEvents(
        client,
        recommendations.map((r) => ({
          workId: r.workId,
          event: 'shown',
          surface: 'micelio',
          modelVersion: micelioModelVersion,
        })),
      ),
    );
  }

  return (
    <AppShell>
      <CanopyHeader title={t('title')} subtitle={t('subtitle')} />
      <main className="mx-auto flex w-full max-w-xl flex-col gap-6 px-4 pb-8 sm:px-6">
        <section
          aria-labelledby="spores-heading"
          className="flex flex-col gap-2 rounded-card border-(length:--border-ink) border-dashed border-border bg-ticket p-4 text-text"
        >
          <h2 id="spores-heading" className="type-heading">
            {t('spores.heading')}
          </h2>
          <p className="type-body">{fresh > 0 ? t('spores.fresh', { count: fresh }) : t('spores.none')}</p>
          <Link href="/spores" className="self-start type-label text-link underline underline-offset-4">
            {t('spores.all')}
          </Link>
        </section>

        {recommendations.length > 0 ? (
          <section aria-labelledby="micelio-heading" className="flex flex-col gap-3">
            <div className="flex flex-col gap-1">
              <h2 id="micelio-heading" className="type-heading text-text">
                {t('list.heading')}
              </h2>
              <p className="type-small text-text-muted">
                {t(micelio.grownOvernight ? 'list.subtitleNight' : 'list.subtitle')}
              </p>
            </div>
            <ul className="flex flex-col gap-4">
              {recommendations.map((item) => (
                <RecommendationCard key={item.workId} item={item} names={names} />
              ))}
            </ul>
            <p className="type-small text-text-muted">{t('privacy')}</p>
          </section>
        ) : (
          <section aria-labelledby="micelio-empty" className={card}>
            <h2 id="micelio-empty" className="type-heading">
              {t('empty.heading')}
            </h2>
            <p className="type-body">{t('empty.body')}</p>
            <div className="flex flex-wrap gap-3">
              <Link href="/" className={buttonClasses('secondary')}>
                {t('empty.rate')}
              </Link>
              <Link href="/friends" className={buttonClasses('quiet')}>
                {t('empty.invite')}
              </Link>
            </div>
          </section>
        )}
      </main>
    </AppShell>
  );
}
