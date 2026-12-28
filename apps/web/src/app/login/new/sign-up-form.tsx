'use client';

import type { SignUpResult } from '@libresca/data';
import { type SignUpIssues, displayNameMaxLength, passwordMinLength, validateSignUp } from '@libresca/domain';
import { useTranslations } from 'next-intl';
import { type FormEvent, useState, useTransition } from 'react';

import { Button, ButtonLink } from '@/components/button';
import { CredentialField, emailInputProps } from '@/components/credential-field';
import { attempt } from '@/lib/attempt';
import { signUpWithEmail } from '@/lib/auth-actions';

/** Creates an account; then the page only says to look in the mail. */
export function SignUpForm() {
  const t = useTranslations('login');
  const [input, setInput] = useState({ name: '', email: '', password: '' });
  const [issues, setIssues] = useState<SignUpIssues>({});
  const [result, setResult] = useState<SignUpResult | null>(null);
  const [pending, start] = useTransition();

  const change = (field: keyof typeof input) => (event: { target: { value: string } }) =>
    setInput((current) => ({ ...current, [field]: event.target.value }));

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const checked = validateSignUp(input);
    setIssues(checked.ok ? {} : checked.issues);
    setResult(null);
    if (!checked.ok) return;
    start(async () => setResult(await attempt(signUpWithEmail(input), 'failed')));
  }

  if (result === 'sent') {
    return (
      <>
        <section role="status" className="flex flex-col gap-3">
          <h2 className="type-title text-text">{t('signUp.sentTitle')}</h2>
          <p className="type-body wrap-break-word text-text">{t('signUp.sentBody', { email: input.email.trim() })}</p>
          <p className="type-body text-text-muted">{t('signUp.sentHelp')}</p>
        </section>
        <ButtonLink href="/login" variant="quiet" className="self-start">
          {t('forgot.back')}
        </ButtonLink>
      </>
    );
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <p className="type-body text-text">{t('signUp.intro')}</p>
      <CredentialField
        id="sign-up-name"
        name="name"
        autoComplete="name"
        label={t('fields.name')}
        hint={t('fields.nameHint')}
        value={input.name}
        onChange={change('name')}
        error={issues.name && t(`issues.name.${issues.name}`, { max: displayNameMaxLength })}
      />
      <CredentialField
        {...emailInputProps}
        id="sign-up-email"
        label={t('fields.email')}
        value={input.email}
        onChange={change('email')}
        error={issues.email && t(`issues.email.${issues.email}`)}
      />
      <CredentialField
        id="sign-up-password"
        type="password"
        name="password"
        autoComplete="new-password"
        label={t('fields.newPassword')}
        hint={t('fields.newPasswordHint', { min: passwordMinLength })}
        value={input.password}
        onChange={change('password')}
        error={issues.password && t(`issues.password.${issues.password}`, { min: passwordMinLength })}
      />
      {result && (
        <p role="alert" className="type-body text-danger">
          {t(`signUp.results.${result}`)}
        </p>
      )}
      <Button type="submit" disabled={pending} className="w-full sm:w-auto sm:self-start">
        {t('signUp.submit')}
      </Button>
      <ButtonLink href="/login" variant="quiet" className="self-start">
        {t('signUp.haveAccount')}
      </ButtonLink>
    </form>
  );
}
