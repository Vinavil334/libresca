import type { Spore } from '@libresca/data';
import type { BoscoEntry } from '@libresca/domain';
import { useTranslations } from 'next-intl';

import { RatingNumber } from '@/components/mushroom-rating';

import { SporeActions } from '../../spores/spore-actions';
import { SporeTicket } from '../../spores/spore-ticket';
import { AskLoan } from './ask-loan';

/**
 * The spores received for this book (F2.6; SCHERMATE_BOSCO.md, "Spora ricevuta"): the
 * ticket with the note, the sender's mushrooms and, when they can lend it, "Chiedilo a…".
 */
export function ReceivedSpores({
  workId,
  spores,
  bosco,
  asked,
}: {
  workId: string;
  spores: Spore[];
  bosco: BoscoEntry[];
  /** Friends the caller already has an open loan with for this book. */
  asked: Set<string>;
}) {
  const t = useTranslations('spores');
  if (spores.length === 0) return null;
  return (
    <section aria-labelledby="spores-heading" className="flex flex-col gap-3">
      <h2 id="spores-heading" className="sr-only">
        {t('book.heading')}
      </h2>
      {spores.map((spore) => {
        const sender = bosco.find((entry) => entry.friend.id === spore.from_user);
        const copyId = sender?.askableCopyId;
        return (
          <SporeTicket key={spore.id} spore={spore} showBook={false}>
            {sender && (sender.ratingQuarter !== null || copyId) && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                {sender.ratingQuarter !== null && <RatingNumber ratingQuarter={sender.ratingQuarter} />}
                {copyId && <span className="type-small">{t('lendable', { name: spore.from_name })}</span>}
              </div>
            )}
            <SporeActions sporeId={spore.id} status={spore.status} name={spore.from_name} />
            {copyId && !asked.has(spore.from_user) && spore.status !== 'read' && spore.status !== 'thanked' && (
              <AskLoan workId={workId} copyId={copyId} name={spore.from_name} />
            )}
            <p className="type-small text-text-muted">{t('privacy', { name: spore.from_name })}</p>
          </SporeTicket>
        );
      })}
    </section>
  );
}
