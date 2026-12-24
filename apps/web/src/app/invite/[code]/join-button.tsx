'use client';

import type { RedeemOutcome } from '@libresca/domain';
import { useTranslations } from 'next-intl';
import { useState, useTransition } from 'react';

import { Button } from '@/components/button';
import { attempt } from '@/lib/attempt';

import { joinWithInvite } from './actions';

/** "Entra nel Bosco di Marta", for a signed-in visitor; a refusal is explained in place. */
export function JoinButton({ code, inviterName }: { code: string; inviterName: string }) {
  const t = useTranslations('invite');
  const [outcome, setOutcome] = useState<Exclude<RedeemOutcome, 'redeemed' | 'already_friends'> | 'failed' | null>(
    null,
  );
  const [pending, start] = useTransition();

  return (
    <div className="flex flex-col gap-3">
      <Button
        type="button"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const result = await attempt(joinWithInvite(code), 'failed');
            if (result !== 'redeemed' && result !== 'already_friends') setOutcome(result);
          })
        }
      >
        {t('join', { name: inviterName })}
      </Button>
      {outcome && (
        <p role="alert" className="type-body text-danger">
          {t(`states.${outcome}`)}
        </p>
      )}
    </div>
  );
}
