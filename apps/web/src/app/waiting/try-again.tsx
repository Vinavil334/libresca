'use client';

import { useTranslations } from 'next-intl';

import { Button } from '@/components/button';

/** Asks for the same address again: once the account can be read, the page the person wanted opens. */
export function TryAgain() {
  const t = useTranslations('failure');
  return (
    <Button type="button" className="self-start" onClick={() => window.location.reload()}>
      {t('retry')}
    </Button>
  );
}
