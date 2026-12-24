import type { ReadingStatus } from '@libresca/domain';
import { useTranslations } from 'next-intl';

import { PantryIcon, PausedIcon, ReadIcon, ReadingIcon } from './icons';

const styles: Record<ReadingStatus, string> = {
  want: 'text-text-muted',
  reading: 'text-warning',
  read: 'text-success',
  // "Messo da parte": a plain word with two bars, never a judgement (SCHERMATE_TANA.md).
  abandoned: 'text-text-muted',
};

const icons = { want: PantryIcon, reading: ReadingIcon, read: ReadIcon, abandoned: PausedIcon };

/**
 * The status of a reading as icon and word (DESIGN_SYSTEM.md, StatusPill).
 * `readCount` turns "Letto" into "Letto 2 volte" when a book was finished more than once.
 */
export function StatusPill({ status, readCount = 0 }: { status: ReadingStatus; readCount?: number }) {
  const t = useTranslations('statusPill');
  const Icon = icons[status];
  return (
    <span className={`inline-flex items-center gap-2 type-label ${styles[status]}`}>
      <Icon width={12} height={12} />
      {status === 'read' && readCount > 1 ? t('readTimes', { count: readCount }) : t(status)}
    </span>
  );
}
