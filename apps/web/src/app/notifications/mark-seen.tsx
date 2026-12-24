'use client';

import { useTranslations } from 'next-intl';
import { useState, useTransition } from 'react';

import { Button } from '@/components/button';
import { attempt } from '@/lib/attempt';

import { markSeen } from './actions';

/** "Segna come viste": the new lucciole move to "Prima". */
export function MarkSeen() {
  const t = useTranslations('fireflies');
  const [failed, setFailed] = useState(false);
  const [busy, start] = useTransition();
  return (
    <div className="flex flex-col gap-1 self-start">
      <Button
        type="button"
        variant="secondary"
        disabled={busy}
        onClick={() => start(async () => setFailed(!(await attempt(markSeen(), false))))}
      >
        {t('markSeen')}
      </Button>
      {failed && (
        <p role="alert" className="type-small text-danger">
          {t('failed')}
        </p>
      )}
    </div>
  );
}
