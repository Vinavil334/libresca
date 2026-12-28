'use client';

import type { PasswordSignInResult } from '@libresca/data';
import { type EmailIssue, checkEmail } from '@libresca/domain';
import { useTranslations } from 'next-intl';
import { type FormEvent, useState, useTransition } from 'react';

import { Button, ButtonLink } from '@/components/button';
import { CredentialField, emailInputProps } from '@/components/credential-field';
import { attempt } from '@/lib/attempt';
import { signInWithEmail } from '@/lib/auth-actions';

/** Signing in with email and password, under the Google button (F2.12). */
export function EmailSignIn() {
  const t = useTranslations('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [issues, setIssues] = useState<{ email?: EmailIssue; password?: 'required' }>({});
  const [result, setResult] = useState<Exclude<PasswordSignInResult, 'signed_in'> | null>(null);
  const [pending, start] = useTransition();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const emailIssue = checkEmail(email) ?? undefined;
    const passwordIssue = password === '' ? ('required' as const) : undefined;
    setIssues({ email: emailIssue, password: passwordIssue });
    setResult(null);
    if (emailIssue || passwordIssue) return;
    start(async () => setResult(await attempt(signInWithEmail(email, password), 'failed')));
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <CredentialField
        {...emailInputProps}
        id="sign-in-email"
        label={t('fields.email')}
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        error={issues.email && t(`issues.email.${issues.email}`)}
      />
      <CredentialField
        id="sign-in-password"
        type="password"
        name="password"
        autoComplete="current-password"
        label={t('fields.password')}
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        error={issues.password && t(`issues.password.${issues.password}`)}
      />
      {result && (
        <p role="alert" className={`type-body ${result === 'unconfirmed' ? 'text-text' : 'text-danger'}`}>
          {t(`signIn.results.${result}`)}
        </p>
      )}
      <Button type="submit" variant="secondary" disabled={pending} className="w-full sm:w-auto sm:self-start">
        {t('signIn.submit')}
      </Button>
      <div className="flex flex-wrap gap-x-4">
        <ButtonLink href="/login/new" variant="quiet">
          {t('signIn.create')}
        </ButtonLink>
        <ButtonLink href="/login/forgot" variant="quiet">
          {t('signIn.forgot')}
        </ButtonLink>
      </div>
    </form>
  );
}
