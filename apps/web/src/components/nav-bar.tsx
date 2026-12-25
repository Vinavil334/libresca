'use client';

import { useTranslations } from 'next-intl';
import Link, { useLinkStatus } from 'next/link';
import { usePathname } from 'next/navigation';

import type { CSSProperties, ReactNode } from 'react';

import { buttonClasses } from './button';
import { SearchIcon } from './icons';

const tab =
  'flex min-h-[3.75rem] min-w-[4rem] flex-col items-center justify-end gap-1 px-1 pb-2 type-nav text-on-wood-muted decoration-2 underline-offset-4 aria-[current=page]:text-on-wood aria-[current=page]:underline lg:min-h-[3.5rem] lg:flex-row lg:items-center lg:gap-2 lg:px-3 lg:pb-[0]';

/** The name of a place, underlined as soon as it is tapped: a slow connection still answers at once. */
function Name({ children }: { children: ReactNode }) {
  const { pending } = useLinkStatus();
  return <span className={pending ? 'text-on-wood underline' : undefined}>{children}</span>;
}

/** A place of the bar, from the sheet of `tools/pixel_art/build.py`. */
function Place({ sprite }: { sprite: 0 | 1 | 2 | 3 }) {
  return <span aria-hidden style={{ '--sprite': sprite } as CSSProperties} className="nav-art shrink-0" />;
}

/**
 * The navigation (DESIGN_SYSTEM.md, NavBar), a plank of wood: at the bottom on a phone, at the top on
 * desktop. Tana, Bosco (F2.1), Cerca, Micelio and Tu: the search holds the scanner too. The
 * Micelio opens the recommendations with the spores on top (F3.1); the spores page counts as Micelio too.
 */
export function NavBar({ newFireflies = 0 }: { newFireflies?: number }) {
  const t = useTranslations('nav');
  const pathname = usePathname();
  const inTana = pathname === '/' || pathname.startsWith('/books') || pathname.startsWith('/shelves');
  const inBosco = ['/friends', '/loans', '/notifications'].some((place) => pathname.startsWith(place));
  const inSearch = pathname === '/add';
  const inMe = pathname === '/me' || pathname.startsWith('/import');
  const current = (active: boolean) => (active ? ('page' as const) : undefined);

  return (
    <nav
      aria-label={t('label')}
      className="fixed inset-x-[0] bottom-[0] z-10 wood pb-[env(safe-area-inset-bottom)] lg:static lg:pb-[0]"
    >
      <ul className="mx-auto flex max-w-5xl items-end justify-around px-2 sm:px-6 lg:items-center lg:justify-start lg:gap-1">
        <li className="hidden lg:mr-4 lg:block">
          <span className="type-heading text-on-wood">{t('brand')}</span>
        </li>
        <li>
          <Link href="/" aria-current={current(inTana)} className={tab}>
            <Place sprite={0} />
            <Name>{t('tana')}</Name>
          </Link>
        </li>
        <li>
          <Link href="/friends" aria-current={current(inBosco)} className={tab}>
            <span className="relative">
              <Place sprite={1} />
              {newFireflies > 0 && (
                <span aria-hidden className="absolute -top-1 -right-1 size-2 border-2 border-shadow bg-honey" />
              )}
            </span>
            <Name>{t('bosco')}</Name>
            {newFireflies > 0 && <span className="sr-only">{t('newFireflies', { count: newFireflies })}</span>}
          </Link>
        </li>
        <li className="lg:hidden">
          <Link href="/add" aria-current={current(inSearch)} className={tab}>
            <span className="-mt-4 grid size-[3.5rem] place-items-center frame-button-primary text-on-wood">
              <SearchIcon />
            </span>
            <Name>{t('search')}</Name>
          </Link>
        </li>
        <li>
          <Link
            href="/micelio"
            aria-current={current(pathname.startsWith('/micelio') || pathname.startsWith('/spores'))}
            className={tab}
          >
            <Place sprite={2} />
            <Name>{t('micelio')}</Name>
          </Link>
        </li>
        <li>
          <Link href="/me" aria-current={current(inMe)} className={tab}>
            <Place sprite={3} />
            <Name>{t('me')}</Name>
          </Link>
        </li>
        <li className="hidden lg:ml-auto lg:block">
          <Link href="/add" aria-current={current(inSearch)} className={buttonClasses('primary')}>
            <SearchIcon />
            {t('searchBook')}
          </Link>
        </li>
      </ul>
    </nav>
  );
}
