'use client';

import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { MouseEvent, ReactNode } from 'react';

import { BackIcon } from './icons';
import { signLinkClasses } from './scene-header';

const quietClasses = 'inline-flex min-h-[2.75rem] items-center gap-1 self-start type-label text-link';

/** The way back to the page above: "Bosco" on the loans, "Tana" on the shelves. */
export function BackLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className={quietClasses}>
      <BackIcon />
      {children}
    </Link>
  );
}

/** The part of the Navigation API used here: Safari and older browsers may not have it. */
interface NavigationHistory {
  currentEntry: { index: number } | null;
  entries(): { url: string | null }[];
}

/** The page of the app visited just before this one, when the browser can tell. */
function previousPath(): string | null {
  const history = (window as { navigation?: NavigationHistory }).navigation;
  const index = history?.currentEntry?.index ?? 0;
  const url = index > 0 ? history?.entries()[index - 1]?.url : null;
  return url ? new URL(url).pathname : null;
}

/**
 * "Indietro" for a page reached from many places, such as a book: it goes back in the
 * history, so a search, its filters and the scroll are found as they were left. Without
 * a page before, or when that page is a form just sent (`skip`), it opens `fallback`.
 */
export function GoBack({ fallback, skip = [] }: { fallback: string; skip?: string[] }) {
  const t = useTranslations('nav');
  const router = useRouter();

  function goBack(event: MouseEvent<HTMLAnchorElement>) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const previous = previousPath();
    if (!previous || previous === window.location.pathname || skip.includes(previous)) return;
    event.preventDefault();
    router.back();
  }

  return (
    <Link href={fallback} onClick={goBack} className={signLinkClasses}>
      <BackIcon />
      {t('back')}
    </Link>
  );
}
