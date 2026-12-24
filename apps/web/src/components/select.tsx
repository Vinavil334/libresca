import type { ComponentProps } from 'react';

import { ChevronDownIcon } from './icons';

/**
 * A native select with its own arrow. The pixel frames are drawn over the browser's arrow, and
 * without one a closed select looks like a text field. `className` styles the select itself:
 * leave room on the right for the arrow.
 */
export function Select({ className = '', ...props }: ComponentProps<'select'>) {
  return (
    <span className="relative block">
      <select {...props} className={`appearance-none ${className}`} />
      <ChevronDownIcon className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 text-text-muted" />
    </span>
  );
}
