'use client';

import { useTranslations } from 'next-intl';
import { useId, useState, useTransition } from 'react';

import { Button } from '@/components/button';
import { Sheet } from '@/components/sheet';
import { attempt } from '@/lib/attempt';

import { leaveFriendship } from './actions';

/** "Togli dal Bosco", confirmed on the ticket. Nobody is told. */
export function RemoveFriend({ id, name }: { id: string; name: string }) {
  const t = useTranslations('friends.list');
  const tFriends = useTranslations('friends');
  const tShelves = useTranslations('shelves');
  const headingId = useId();
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  const [pending, start] = useTransition();

  return (
    <>
      <Button type="button" variant="danger" onClick={() => setOpen(true)}>
        {t('remove')}
      </Button>
      {open && (
        <Sheet labelledBy={headingId} variant="ticket" onClose={() => setOpen(false)}>
          <div className="flex flex-col gap-4">
            <h2 id={headingId} className="type-body text-text">
              {t('removeConfirm', { name })}
            </h2>
            {failed && (
              <p role="alert" className="type-small text-danger">
                {tFriends('failed')}
              </p>
            )}
            <div className="flex flex-wrap gap-3">
              <Button
                type="button"
                disabled={pending}
                data-autofocus
                onClick={() =>
                  start(async () => {
                    const left = await attempt(leaveFriendship(id), false);
                    setFailed(!left);
                    if (left) setOpen(false);
                  })
                }
              >
                {t('remove')}
              </Button>
              <Button type="button" variant="quiet" onClick={() => setOpen(false)}>
                {tShelves('cancel')}
              </Button>
            </div>
          </div>
        </Sheet>
      )}
    </>
  );
}
