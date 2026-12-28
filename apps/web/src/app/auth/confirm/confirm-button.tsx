'use client';

import type { EmailLinkType } from '@libresca/data';
import { useTranslations } from 'next-intl';
import { useState, useTransition } from 'react';

import { Button, ButtonLink } from '@/components/button';
import { attempt } from '@/lib/attempt';
import { confirmEmailLink } from '@/lib/auth-actions';

/** Uses the link; when it no longer works, says where to go instead. */
export function ConfirmButton({ type, tokenHash }: { type: EmailLinkType; tokenHash: string }) {
  const t = useTranslations('login.confirm');
  const [result, setResult] = useState<'expired' | 'failed' | null>(null);
  const [pending, start] = useTransition();

  return (
    <>
      {result && (
        <p role="alert" className="type-body text-danger">
          {t(`results.${result}`)}
        </p>
      )}
      {result === 'expired' ? (
        <ConfirmWayOut type={type} />
      ) : (
        <Button
          type="button"
          disabled={pending}
          className="w-full sm:w-auto sm:self-start"
          onClick={() => start(async () => setResult(await attempt(confirmEmailLink(type, tokenHash), 'failed')))}
        >
          {t(`${type}.submit`)}
        </Button>
      )}
    </>
  );
}

/** A new link: for the password from its page, for the confirmation by signing in, which sends it again. */
export function ConfirmWayOut({ type }: { type: EmailLinkType }) {
  const t = useTranslations('login.confirm');
  return (
    <ButtonLink
      href={type === 'recovery' ? '/login/forgot' : '/login'}
      variant="secondary"
      className="w-full sm:w-auto sm:self-start"
    >
      {t(type === 'recovery' ? 'again' : 'signIn')}
    </ButtonLink>
  );
}
