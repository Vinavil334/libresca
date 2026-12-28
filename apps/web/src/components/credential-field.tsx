import type { InputHTMLAttributes } from 'react';

import { FormField, inputClasses } from '@/app/add/form-field';

/** A field of the sign-in forms: label, hint and error tied to the input. */
export function CredentialField({
  id,
  label,
  hint,
  error,
  ...input
}: InputHTMLAttributes<HTMLInputElement> & { id: string; label: string; hint?: string; error?: string }) {
  return (
    <FormField id={id} label={label} hint={hint} error={error}>
      <input
        {...input}
        id={id}
        aria-invalid={Boolean(error) || undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        className={inputClasses}
      />
    </FormField>
  );
}

/** What every email field needs on a phone keyboard. */
export const emailInputProps = {
  type: 'email',
  name: 'email',
  autoComplete: 'email',
  autoCapitalize: 'none',
  spellCheck: false,
} as const;
