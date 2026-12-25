import { type Loan, listLoans } from '@libresca/data';
import { editionCoverUrl, groupLoans, isCalm, localDate, monthsBetween } from '@libresca/domain';
import { defaultTimeZone } from '@libresca/i18n';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import type { ReactNode } from 'react';

import { ButtonLink } from '@/components/button';
import { BookCover } from '@/components/book-cover';
import { BackLink } from '@/components/back-link';
import { SceneHeader } from '@/components/scene-header';
import { AppShell } from '@/components/app-shell';
import { supabaseEnv } from '@/lib/supabase/env';
import { createSupabaseServerClient, currentUserId } from '@/lib/supabase/server';

import { AnswerRequest, LoanButton } from './loan-actions';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('loans');
  return { title: t('title') };
}

type Props = { searchParams: Promise<{ side?: string }> };

const plain = 'flex flex-col gap-3 ruled';
const ticket = 'on-paper flex flex-col gap-3 frame-note p-3';
const honey = 'on-paper flex flex-col gap-3 frame-note-honey p-3';

/** A book in a loan card: cover, title linking to the book page, and what is said of the loan. */
function LoanBook({ loan, children }: { loan: Loan; children?: ReactNode }) {
  const { url } = supabaseEnv();
  const edition = loan.work?.editions.find((item) => item.id === loan.edition_id) ?? null;
  const title = loan.work?.title ?? '';
  return (
    <div className="flex items-start gap-3">
      <BookCover title={title} url={editionCoverUrl(edition, url)} size="small" />
      <div className="flex min-w-[0] flex-1 flex-col gap-1">
        <Link
          href={`/books/${loan.work_id}`}
          className="type-title-s wrap-break-word underline decoration-2 underline-offset-4"
        >
          {title}
        </Link>
        {children}
      </div>
    </div>
  );
}

/** A section with its heading; nothing when it has no loans. */
function Section({
  id,
  heading,
  className,
  children,
}: {
  id: string;
  heading: string;
  className: string;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className={className}>
      <h2 id={id} className="type-heading">
        {heading}
      </h2>
      <ul className="flex flex-col gap-5">{children}</ul>
    </section>
  );
}

/**
 * Prestiti (F2.5; SCHERMATE_BOSCO.md): the books the user lent, with the requests first,
 * and the books lent to them. Requests and reminders show up here until the lucciole
 * (in-app notifications) arrive with F2.8.
 */
export default async function LoansPage({ searchParams }: Props) {
  const t = await getTranslations('loans');
  const tNav = await getTranslations('nav');
  const side = (await searchParams).side === 'borrowed' ? 'borrowed' : 'lent';
  const client = await createSupabaseServerClient();
  const userId = await currentUserId(client);
  const loans = userId ? await listLoans(client) : null;
  const today = localDate(new Date(), defaultTimeZone);

  if (!loans || !userId) {
    return (
      <AppShell>
        <SceneHeader scene="loans" title={t('title')} subtitle={t('subtitle')} />
        <main className="mx-auto w-full max-w-xl px-4 pt-6 pb-8 sm:px-6">
          <p role="alert" className="type-body text-danger">
            {t('error')}
          </p>
        </main>
      </AppShell>
    );
  }

  const { lent, borrowed } = groupLoans(loans, userId);
  const lentCount = lent.requests.length + lent.toHandOver.length + lent.travelling.length;
  const borrowedCount = borrowed.asked.length + borrowed.toPickUp.length + borrowed.withYou.length;
  const name = (loan: Loan) => (loan.lender_id === userId ? loan.borrower_name : loan.lender_name) ?? '';
  const title = (loan: Loan) => loan.work?.title ?? '';

  const tab = (value: 'lent' | 'borrowed', label: string) => (
    <Link
      href={value === 'lent' ? '/loans' : '/loans?side=borrowed'}
      aria-current={side === value ? 'page' : undefined}
      className={`inline-flex min-h-[2.5rem] items-center px-2 type-label ${side === value ? 'frame-chip-on text-on-honey' : 'frame-chip text-text'}`}
    >
      {label}
    </Link>
  );

  return (
    <AppShell>
      <SceneHeader scene="loans" title={t('title')} subtitle={t('subtitle')} />
      <main className="mx-auto flex w-full max-w-xl flex-col gap-6 px-4 pt-6 pb-8 sm:px-6">
        <BackLink href="/friends">{tNav('bosco')}</BackLink>
        <nav aria-label={t('sides.label')} className="inline-flex flex-wrap gap-1 self-start">
          {tab('lent', t('sides.lent', { count: lentCount }))}
          {tab('borrowed', t('sides.borrowed', { count: borrowedCount }))}
        </nav>

        {side === 'lent' ? (
          <>
            {lent.requests.length > 0 && (
              <Section id="requests" heading={t('requests.heading')} className={honey}>
                {lent.requests.map((loan) => (
                  <li key={loan.id} className="flex flex-col gap-3">
                    <LoanBook loan={loan}>
                      <p className="type-body-strong">{t('requests.knocks', { name: name(loan) })}</p>
                      {loan.note && <p className="type-note wrap-break-word">{loan.note}</p>}
                    </LoanBook>
                    <AnswerRequest loanId={loan.id} name={name(loan)} />
                  </li>
                ))}
              </Section>
            )}
            {lent.toHandOver.length > 0 && (
              <Section id="to-hand-over" heading={t('toHandOver.heading')} className={honey}>
                {lent.toHandOver.map((loan) => (
                  <li key={loan.id} className="flex flex-col gap-3">
                    <LoanBook loan={loan}>
                      <p className="type-body">{t('toHandOver.to', { name: name(loan) })}</p>
                      {loan.due_on && (
                        <p className="type-small">
                          {t('travelling.due', { date: new Date(`${loan.due_on}T12:00:00`) })}
                        </p>
                      )}
                    </LoanBook>
                    <div className="self-start">
                      <LoanButton loanId={loan.id} action="handOver" label={t('toHandOver.handOver')} />
                    </div>
                  </li>
                ))}
              </Section>
            )}
            {lent.travelling.length > 0 && (
              <Section id="travelling" heading={t('travelling.heading')} className="flex flex-col gap-3 text-text">
                {lent.travelling.map((loan) => {
                  const calm = isCalm(loan, today);
                  const details = [
                    loan.borrower_id ? null : t('travelling.outside'),
                    loan.lent_on
                      ? calm
                        ? t('travelling.for', { months: monthsBetween(loan.lent_on, today) })
                        : t('travelling.since', { date: new Date(`${loan.lent_on}T12:00:00`) })
                      : t('travelling.noDate'),
                    loan.due_on && !calm ? t('travelling.due', { date: new Date(`${loan.due_on}T12:00:00`) }) : null,
                  ].filter(Boolean);
                  return (
                    <li key={loan.id} className={ticket}>
                      <LoanBook loan={loan}>
                        <p className="type-body-strong">
                          {calm ? t('travelling.calm', { name: name(loan) }) : t('travelling.at', { name: name(loan) })}
                        </p>
                        <p className="type-small text-text-muted">{details.join(' · ')}</p>
                      </LoanBook>
                      <div className="flex flex-wrap items-start gap-3">
                        <LoanButton loanId={loan.id} action="returned" label={t('travelling.returned')} />
                        {loan.borrower_id && !loan.reminded_at && (
                          <LoanButton
                            loanId={loan.id}
                            action="remind"
                            variant="secondary"
                            label={t('travelling.remind', { name: name(loan) })}
                          />
                        )}
                      </div>
                      {loan.borrower_id &&
                        (loan.reminded_at ? (
                          <p className="type-small text-text-muted">
                            {t('travelling.reminded', { date: new Date(loan.reminded_at) })}
                          </p>
                        ) : (
                          <p className="type-small text-text-muted">
                            {t('travelling.remindNote', { title: title(loan) })}
                          </p>
                        ))}
                    </li>
                  );
                })}
              </Section>
            )}
            {lentCount === 0 && <p className="type-body text-text">{t('emptyLent')}</p>}
            {lent.back.length > 0 && (
              <Section
                id="back"
                heading={t('back.heading', { count: lent.back.length })}
                className="flex flex-col gap-3 text-text"
              >
                {lent.back.map((loan) => (
                  <li key={loan.id}>
                    <LoanBook loan={loan}>
                      <p className="type-small text-text-muted">
                        {t('back.line', { name: name(loan), date: new Date(`${loan.returned_on}T12:00:00`) })}
                      </p>
                    </LoanBook>
                  </li>
                ))}
              </Section>
            )}
            <div className="flex flex-col items-start gap-2 ruled">
              <p className="type-body text-text">{t('lendHint')}</p>
              <ButtonLink href="/?show=lendable" variant="secondary">
                {t('lendPick')}
              </ButtonLink>
            </div>
          </>
        ) : (
          <>
            {borrowed.toPickUp.length + borrowed.withYou.length + borrowed.asked.length + borrowed.declined.length >
              0 && (
              <ul className="flex flex-col gap-4">
                {borrowed.toPickUp.map((loan) => (
                  <li key={loan.id} className={honey}>
                    <LoanBook loan={loan}>
                      <p className="type-body-strong">{t('borrowed.toPickUp', { name: name(loan) })}</p>
                      {loan.due_on && (
                        <p className="type-small">
                          {t('travelling.due', { date: new Date(`${loan.due_on}T12:00:00`) })}
                        </p>
                      )}
                    </LoanBook>
                  </li>
                ))}
                {borrowed.withYou.map((loan) => (
                  <li key={loan.id} className={ticket}>
                    <LoanBook loan={loan}>
                      <p className="type-body-strong">{t('borrowed.withYou', { name: name(loan) })}</p>
                      <p className="type-small text-text-muted">
                        {[
                          loan.lent_on ? t('travelling.since', { date: new Date(`${loan.lent_on}T12:00:00`) }) : null,
                          loan.due_on ? t('travelling.due', { date: new Date(`${loan.due_on}T12:00:00`) }) : null,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                      {loan.reminded_at && (
                        <p className="type-note wrap-break-word">
                          {t('borrowed.reminder', { name: name(loan), title: title(loan) })}
                        </p>
                      )}
                    </LoanBook>
                  </li>
                ))}
                {borrowed.asked.map((loan) => (
                  <li key={loan.id} className={plain}>
                    <LoanBook loan={loan}>
                      <p className="type-body">{t('borrowed.asked', { name: name(loan) })}</p>
                      {loan.note && <p className="type-note wrap-break-word">{loan.note}</p>}
                    </LoanBook>
                    <div className="self-start">
                      <LoanButton loanId={loan.id} action="withdraw" variant="quiet" label={t('borrowed.withdraw')} />
                    </div>
                  </li>
                ))}
                {borrowed.declined.map((loan) => (
                  <li key={loan.id} className={plain}>
                    <LoanBook loan={loan}>
                      <p className="type-body">{t('borrowed.declined', { name: name(loan) })}</p>
                    </LoanBook>
                  </li>
                ))}
              </ul>
            )}
            {borrowedCount === 0 && <p className="type-body text-text">{t('emptyBorrowed')}</p>}
            {borrowed.back.length > 0 && (
              <Section
                id="borrowed-back"
                heading={t('back.heading', { count: borrowed.back.length })}
                className="flex flex-col gap-3 text-text"
              >
                {borrowed.back.map((loan) => (
                  <li key={loan.id}>
                    <LoanBook loan={loan}>
                      <p className="type-small text-text-muted">
                        {t('borrowed.back', { name: name(loan), date: new Date(`${loan.returned_on}T12:00:00`) })}
                      </p>
                    </LoanBook>
                  </li>
                ))}
              </Section>
            )}
          </>
        )}
      </main>
    </AppShell>
  );
}
