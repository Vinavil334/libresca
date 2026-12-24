import type it from '../messages/it.json';

/** Languages the app can speak. Only Italian for now; more arrive in F5.11. */
export const locales = ['it'] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = 'it';
/**
 * The day and the hour the server speaks of. The browser knows the user's own; the server
 * runs in UTC, where an evening in Italy can already be, or still be, another day.
 */
export const defaultTimeZone = 'Europe/Rome';

/** Italian is the reference: every other language must have the same keys. */
export type Messages = typeof it;

const loaders: Record<Locale, () => Promise<{ default: Messages }>> = {
  it: () => import('../messages/it.json'),
};

export function isLocale(value: string): value is Locale {
  return (locales as readonly string[]).includes(value);
}

export async function loadMessages(locale: Locale): Promise<Messages> {
  return (await loaders[locale]()).default;
}
