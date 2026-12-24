import Link from 'next/link';
import type { ButtonHTMLAttributes, ComponentProps } from 'react';

type Variant = 'primary' | 'secondary' | 'quiet' | 'danger';

const base =
  'inline-flex min-h-[3rem] items-center justify-center gap-2 type-button text-center disabled:cursor-wait disabled:opacity-60';

const variants: Record<Variant, string> = {
  // One primary action per screen (DESIGN_SYSTEM.md): a painted tile, next to plain wooden ones.
  primary: 'frame-button-primary px-3 text-on-wood',
  secondary: 'frame-button-wood px-3 text-on-wood',
  quiet: 'type-label text-link underline decoration-2 underline-offset-4',
  // Removing something: a quiet link in the danger colour, always followed by a confirmation.
  danger: 'type-label text-danger underline decoration-2 underline-offset-4',
};

/** The classes of a button, for elements that look like one, such as links. */
export function buttonClasses(variant: Variant = 'primary', className = ''): string {
  return `${base} ${variants[variant]} ${className}`;
}

export function Button({
  variant = 'primary',
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return <button {...props} className={buttonClasses(variant, className)} />;
}

/** A link that looks like a button: navigation, not an action. */
export function ButtonLink({
  variant = 'primary',
  className = '',
  ...props
}: ComponentProps<typeof Link> & { variant?: Variant }) {
  return <Link {...props} className={buttonClasses(variant, className)} />;
}
