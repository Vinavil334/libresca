'use client';

import type { PasswordResetResult } from '@libresca/data';
import { type EmailIssue, checkEmail } from '@libresca/domain';
import { useTranslations } from 'next-intl';
import { type FormEvent, useState, useTransition } from 'react';

import { Button, ButtonLink } from '@/components/button';
import { CredentialField, emailInputProps } from '@/components/credential-field';
import { attempt } from '@/lib/attempt';
import { sendPasswordReset } from '@/lib/auth-actions';

/** Asks for the email that lets the person choose a new password. */
export function ForgotForm() {
  const t = useTranslations('login');
  const [email, setEmail] = useState('');
  const [issue, setIssue] = useState<EmailIssue | null>(null);
  const [result, setResult] = useState<PasswordResetResult | null>(null);
  const [pending, start] = useTransition();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const found = checkEmail(email);
    setIssue(found);
    setResult(null);
    if (found) return;
    start(async () => setResult(await attempt(sendPasswordReset(email), 'failed')));
  }

  const back = (
    <ButtonLink href="/login" variant="quiet" className="self-start">
      {t('forgot.back')}
    </ButtonLink>
  );

  if (result === 'sent') {
    return (
      <>
        <section role="status" className="flex flex-col gap-3">
          <h2 className="type-title text-text">{t('forgot.sentTitle')}</h2>
          <p className="type-body wrap-break-word text-text">{t('forgot.sentBody', { email: email.trim() })}</p>
        </section>
        {back}
      </>
    );
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <p className="type-body text-text">{t('forgot.intro')}</p>
      <CredentialField
        {...emailInputProps}
        id="forgot-email"
        label={t('fields.email')}
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        error={issue ? t(`issues.email.${issue}`) : undefined}
      />
      {result && (
        <p role="alert" className="type-body text-danger">
          {t(`forgot.results.${result}`)}
        </p>
      )}
      <Button type="submit" disabled={pending} className="w-full sm:w-auto sm:self-start">
        {t('forgot.submit')}
      </Button>
      {back}
    </form>
  );
}
