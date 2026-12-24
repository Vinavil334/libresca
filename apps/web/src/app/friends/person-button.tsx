'use client';

import { useTranslations } from 'next-intl';
import { type ComponentProps, useState, useTransition } from 'react';

import { Button } from '@/components/button';
import { attempt } from '@/lib/attempt';

/** An action about a person, such as "Accetta", that says so when it does not go through. */
export function PersonButton({
  action,
  label,
  variant,
}: {
  action: () => Promise<boolean>;
  label: string;
  variant?: ComponentProps<typeof Button>['variant'];
}) {
  const t = useTranslations('friends');
  const [failed, setFailed] = useState(false);
  const [pending, start] = useTransition();
  return (
    <span className="flex flex-col gap-1">
      <Button
        type="button"
        variant={variant}
        disabled={pending}
        onClick={() => start(async () => setFailed(!(await attempt(action(), false))))}
      >
        {label}
      </Button>
      {failed && (
        <span role="alert" className="type-small text-danger">
          {t('failed')}
        </span>
      )}
    </span>
  );
}
