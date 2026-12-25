import { expect, test } from '@playwright/test';

import { type TestAccount, createAccount, deleteAccount, deleteWork, signIn, signInClient } from './support/accounts';

/** A made-up word, so titles from parallel runs never match each other. */
const token = () => `sentiero${Math.random().toString(36).slice(2, 8)}`;

test.describe('finding the way', () => {
  let ada: TestAccount;
  const word = token();
  const workIds: string[] = [];

  test.beforeEach(async () => {
    ada = await createAccount('active');
    const { client } = await signInClient(ada);
    for (const title of [`Seta ${word}`, `Stoner ${word}`]) {
      const { data, error } = await client.rpc('create_edition', {
        entry: { work: { title, authors: [{ name: 'Ada Muskio' }] }, edition: { publisher: 'Sottobosco' } },
      });
      expect(error).toBeNull();
      const ids = data as { work_id: string; edition_id: string };
      workIds.push(ids.work_id);
      // Seta is owned and read; Stoner is only in the catalog.
      if (workIds.length > 1) continue;
      expect((await client.from('copies').insert({ edition_id: ids.edition_id })).error).toBeNull();
      expect((await client.from('readings').insert({ work_id: ids.work_id, status: 'read' })).error).toBeNull();
    }
  });
  test.afterEach(async () => {
    for (const id of workIds.splice(0)) await deleteWork(id);
    await deleteAccount(ada);
  });

  test('the search is in the bar, says what is already yours and is found again on the way back', async ({
    page,
    context,
    baseURL,
  }) => {
    await signIn(context, ada, baseURL!);
    await page.goto('/');
    const bar = page.getByRole('navigation', { name: 'Navigazione' });
    await bar.getByRole('link', { name: /^Cerca/ }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Cerca un libro' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Scansiona il codice a barre' })).toBeVisible();

    const box = page.getByRole('searchbox', { name: 'Titolo, autore o ISBN' });
    await box.fill(word);
    await page.getByRole('button', { name: 'Cerca', exact: true }).click();
    const catalog = page.getByRole('region', { name: 'Già nel catalogo' });
    const seta = catalog.getByRole('listitem').filter({ hasText: `Seta ${word}` });
    await expect(seta).toContainText("Ce l'hai");
    await expect(seta).toContainText('Letto');
    await expect(catalog.getByRole('listitem').filter({ hasText: `Stoner ${word}` })).not.toContainText("Ce l'hai");

    await catalog.getByRole('link', { name: `Stoner ${word}` }).click();
    await expect(page.getByRole('heading', { level: 1, name: `Stoner ${word}` })).toBeVisible();
    await page.getByRole('link', { name: 'Indietro' }).click();
    await expect(box).toHaveValue(word);
    await expect(catalog.getByRole('listitem')).toHaveCount(2);

    // "Cerca" in the bar starts afresh.
    await bar.getByRole('link', { name: /^Cerca/ }).click();
    await expect(box).toHaveValue('');
    await expect(catalog).toHaveCount(0);
  });

  test('the Tana keeps its search and filters while a book is open', async ({ page, context, baseURL }) => {
    await signIn(context, ada, baseURL!);
    await page.goto('/');
    const box = page.getByRole('searchbox', { name: 'Cerca nella tua Tana' });
    await box.fill('seta');
    await page.getByRole('button', { name: 'Letti' }).click();
    await expect(page.getByText('1 su 1 · solo Letti')).toBeVisible();
    await page.getByRole('link', { name: new RegExp(`Seta ${word}`) }).click();
    await expect(page.getByRole('heading', { level: 1, name: `Seta ${word}` })).toBeVisible();

    await page.getByRole('link', { name: 'Indietro' }).click();
    await expect(box).toHaveValue('seta');
    await expect(page.getByRole('button', { name: 'Letti' })).toHaveAttribute('aria-pressed', 'true');

    // By keyboard: in development the Next.js badge covers this corner of a phone.
    await page.getByRole('navigation', { name: 'Navigazione' }).getByRole('link', { name: 'Tana' }).press('Enter');
    await expect(box).toHaveValue('');
    await expect(page.getByRole('button', { name: 'Letti' })).toHaveAttribute('aria-pressed', 'false');
  });

  test('a book opened from a link still has a way back', async ({ page, context, baseURL }) => {
    await signIn(context, ada, baseURL!);
    await page.goto(`/books/${workIds[1]}`);
    await page.getByRole('link', { name: 'Indietro' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'La tua Tana' })).toBeVisible();
  });
});
