'use client';

import type { NewPasswordResult } from '@libresca/data';
import { type PasswordIssue, checkNewPassword, passwordMinLength } from '@libresca/domain';
import { useTranslations } from 'next-intl';
import { type FormEvent, useState, useTransition } from 'react';

import { Button, ButtonLink } from '@/components/button';
import { CredentialField } from '@/components/credential-field';
import { attempt } from '@/lib/attempt';
import { saveNewPassword } from '@/lib/auth-actions';

export function NewPasswordForm({ email }: { email: string }) {
  const t = useTranslations('login');
  const [password, setPassword] = useState('');
  const [issue, setIssue] = useState<PasswordIssue | null>(null);
  const [result, setResult] = useState<Exclude<NewPasswordResult, 'saved'> | null>(null);
  const [pending, start] = useTransition();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const found = checkNewPassword(password);
    setIssue(found);
    setResult(null);
    if (found) return;
    start(async () => setResult(await attempt(saveNewPassword(password), 'failed')));
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <p className="type-body text-text">{t('newPassword.intro')}</p>
      {/* Tells the password manager whose password this is. */}
      <input type="text" name="email" autoComplete="username" value={email} readOnly hidden />
      <CredentialField
        id="new-password"
        type="password"
        name="password"
        autoComplete="new-password"
        label={t('fields.newPassword')}
        hint={t('fields.newPasswordHint', { min: passwordMinLength })}
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        error={issue ? t(`issues.password.${issue}`, { min: passwordMinLength }) : undefined}
      />
      {result && (
        <p role="alert" className="type-body text-danger">
          {t(`newPassword.results.${result}`)}
        </p>
      )}
      {result === 'expired' ? (
        <ButtonLink href="/login/forgot" variant="secondary" className="self-start">
          {t('newPassword.again')}
        </ButtonLink>
      ) : (
        <Button type="submit" disabled={pending} className="w-full sm:w-auto sm:self-start">
          {t('newPassword.submit')}
        </Button>
      )}
    </form>
  );
}
