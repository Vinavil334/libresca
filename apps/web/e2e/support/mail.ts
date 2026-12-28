import { type APIRequestContext, expect } from '@playwright/test';

/** Mailpit keeps every email the local stack sends (`local_smtp` in supabase/config.toml). */
const mailpit = 'http://127.0.0.1:54324/api/v1';

/**
 * The link of the newest email with this subject, as a path of the app under test:
 * the email points at `site_url`, the tests run on another port.
 */
export async function emailLink(request: APIRequestContext, to: string, subject: string): Promise<string> {
  let html = '';
  await expect
    .poll(async () => {
      const found = await request.get(`${mailpit}/search`, {
        params: { query: `to:"${to}" subject:"${subject}"`, limit: 1 },
      });
      const id = (await found.json()).messages?.[0]?.ID;
      if (id) html = (await (await request.get(`${mailpit}/message/${id}`)).json()).HTML;
      return Boolean(id);
    })
    .toBe(true);
  const href = /href="([^"]+)"/.exec(html)?.[1]?.replaceAll('&amp;', '&');
  if (!href) throw new Error(`No link in the email "${subject}"`);
  const url = new URL(href);
  return url.pathname + url.search;
}
