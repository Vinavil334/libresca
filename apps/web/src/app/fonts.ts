import { Literata } from 'next/font/google';
import localFont from 'next/font/local';

// The two families of the design system (docs/design/DESIGN_SYSTEM.md), both served from our domain.
// The `variable` names override --font-display and --font-body from tokens.css on <body>,
// so every .type-* class and font-* utility picks up the self-hosted files.

/** The pixel font of Funghesca, with more accents: built by tools/pixel_art/build.py. */
export const fontDisplay = localFont({
  src: './fonts/sottobosco.woff2',
  display: 'swap',
  variable: '--font-display',
  adjustFontFallback: false,
});

/** A typeface made for reading books. Czech and Polish names need latin-ext. */
export const fontBody = Literata({
  subsets: ['latin', 'latin-ext'],
  style: ['normal', 'italic'],
  display: 'swap',
  variable: '--font-body',
});
