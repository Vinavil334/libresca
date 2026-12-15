import { type Spore, listSpores, logRecoEvents } from '@libresca/data';
import { groupSpores } from '@libresca/domain';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { after } from 'next/server';
import type { ReactNode } from 'react';

import { CanopyHeader } from '@/components/canopy-header';
import { AppShell } from '@/components/app-shell';
import { createSupabaseServerClient, currentUserId } from '@/lib/supabase/server';

import { SporeActions } from './spore-actions';
import { SporeBook, SporeSteps, SporeTicket } from './spore-ticket';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('spores');
  return { title: t('title') };
}

type Props = { searchParams: Promise<{ side?: string }> };

/** A group of spores with its heading; nothing when it is empty. */
function Group({
  id,
  heading,
  spores,
  children,
}: {
  id: string;
  heading: string;
  spores: Spore[];
  children: (spore: Spore) => ReactNode;
}) {
  if (spores.length === 0) return null;
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3">
      <h2 id={id} className="type-heading text-text">
        {heading}
      </h2>
      <ul className="flex flex-col gap-4">
        {spores.map((spore) => (
          <li key={spore.id}>{children(spore)}</li>
        ))}
      </ul>
    </section>
  );
}

/**
 * Spore (F2.6; SCHERMATE_BOSCO.md): the books friends recommended, by step, and the ones
 * the user sent, each recipient on their own. The Micelio of F3 will put them on top.
 */
export default async function SporesPage({ searchParams }: Props) {
  const t = await getTranslations('spores');
  const side = (await searchParams).side === 'sent' ? 'sent' : 'received';
  const client = await createSupabaseServerClient();
  const userId = await currentUserId(client);
  const spores = userId ? await listSpores(client) : null;

  if (!spores || !userId) {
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

  const { received, sent } = groupSpores(spores, userId);
  if (side === 'received' && received.fresh.length > 0) {
    after(() =>
      logRecoEvents(
        client,
        received.fresh.map((spore) => ({ workId: spore.work_id, event: 'shown', surface: 'spore' })),
      ),
    );
  }
  const receivedCount = received.fresh.length + received.saved.length + received.toThank.length + received.done.length;

  const tab = (value: 'received' | 'sent', label: string) => (
    <Link
      href={value === 'received' ? '/spores' : '/spores?side=sent'}
      aria-current={side === value ? 'page' : undefined}
      className={`inline-flex min-h-[2.5rem] items-center rounded-pill px-4 type-label ${side === value ? 'bg-inverse text-on-inverse' : 'text-text'}`}
    >
      {label}
    </Link>
  );

  return (
    <AppShell>
      <CanopyHeader title={t('title')} subtitle={t('subtitle')} />
      <main className="mx-auto flex w-full max-w-xl flex-col gap-6 px-4 pb-8 sm:px-6">
        <nav
          aria-label={t('sides.label')}
          className="inline-flex self-start rounded-pill border-(length:--border-ink) border-border bg-surface-raised p-1"
        >
          {tab('received', t('sides.received', { count: receivedCount }))}
          {tab('sent', t('sides.sent', { count: sent.length }))}
        </nav>

        {side === 'received' ? (
          <>
            {received.toThank.map((spore) => (
              <section
                key={spore.id}
                aria-label={t('finished', { title: spore.work?.title ?? '' })}
                className="flex flex-col gap-3 rounded-card border-(length:--border-ink) border-border bg-honey p-4 text-on-honey"
              >
                <SporeBook spore={spore}>
                  <p className="type-body-strong">{t('finished', { title: spore.work?.title ?? '' })}</p>
                  <p className="type-small">{t('finishedFrom', { name: spore.from_name })}</p>
                </SporeBook>
                <SporeActions sporeId={spore.id} status={spore.status} name={spore.from_name} />
              </section>
            ))}
            <Group id="fresh" heading={t('groups.fresh')} spores={received.fresh}>
              {(spore) => (
                <SporeTicket spore={spore}>
                  <SporeActions sporeId={spore.id} status={spore.status} name={spore.from_name} />
                </SporeTicket>
              )}
            </Group>
            <Group id="saved" heading={t('groups.saved')} spores={received.saved}>
              {(spore) => (
                <SporeTicket spore={spore}>
                  <SporeActions sporeId={spore.id} status={spore.status} name={spore.from_name} />
                </SporeTicket>
              )}
            </Group>
            <Group id="read" heading={t('groups.read')} spores={received.done}>
              {(spore) => (
                <SporeTicket spore={spore}>
                  <p className="type-small text-text-muted">{t('readThanked')}</p>
                </SporeTicket>
              )}
            </Group>
            {receivedCount === 0 && <p className="type-body text-text">{t('emptyReceived')}</p>}
            {receivedCount > 0 && <p className="type-small text-text-muted">{t('privacyAll')}</p>}
          </>
        ) : (
          <>
            {sent.length === 0 ? (
              <p className="type-body text-text">{t('emptySent')}</p>
            ) : (
              <ul className="flex flex-col gap-4">
                {sent.map((spore) => (
                  <li
                    key={spore.id}
                    className="flex flex-col gap-3 rounded-card border-(length:--border-ink) border-border bg-surface-raised p-4 text-text"
                  >
                    <SporeBook spore={spore}>
                      <p className="type-body-strong">{t('to', { name: spore.to_name })}</p>
                      {spore.note && <p className="type-note wrap-break-word whitespace-pre-line">{spore.note}</p>}
                    </SporeBook>
                    <SporeSteps spore={spore} />
                    {spore.thanks_note && (
                      <figure className="flex flex-col gap-1 rounded-card bg-ticket p-3">
                        <figcaption className="type-small text-text-muted">
                          {t('thanksFrom', { name: spore.to_name })}
                        </figcaption>
                        <blockquote className="type-note wrap-break-word whitespace-pre-line">
                          {spore.thanks_note}
                        </blockquote>
                      </figure>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </main>
    </AppShell>
  );
}
