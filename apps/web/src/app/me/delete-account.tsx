'use client';

import { useTranslations } from 'next-intl';
import { useId, useState, useTransition } from 'react';

import { Button } from '@/components/button';
import { Sheet } from '@/components/sheet';
import { attempt } from '@/lib/attempt';

import { deleteAccount } from './actions';

/** "Elimina l'account" (F2.10), always confirmed on a ticket. On success the action leaves for /login. */
export function DeleteAccount() {
  const t = useTranslations('me.deleteAccount');
  const headingId = useId();
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  const [pending, start] = useTransition();

  return (
    <>
      <Button type="button" variant="danger" className="self-start" onClick={() => setOpen(true)}>
        {t('action')}
      </Button>
      {open && (
        <Sheet labelledBy={headingId} variant="ticket" onClose={() => setOpen(false)}>
          <div className="flex flex-col gap-4">
            <h2 id={headingId} className="type-heading text-text">
              {t('confirmTitle')}
            </h2>
            <p className="type-body text-text">{t('confirmBody')}</p>
            <p className="type-small text-text-muted">{t('confirmExport')}</p>
            {failed && (
              <p role="alert" className="type-small text-danger">
                {t('error')}
              </p>
            )}
            <div className="flex flex-wrap gap-3">
              <Button type="button" variant="secondary" data-autofocus onClick={() => setOpen(false)}>
                {t('cancel')}
              </Button>
              <Button
                type="button"
                variant="danger"
                disabled={pending}
                onClick={() =>
                  start(async () => {
                    setFailed(false);
                    setFailed(!(await attempt(deleteAccount(), false)));
                  })
                }
              >
                {t('confirm')}
              </Button>
            </div>
          </div>
        </Sheet>
      )}
    </>
  );
}
