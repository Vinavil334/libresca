import { expect, test } from '@playwright/test';

import { type TestAccount, createAccount, deleteAccount, deleteWork, signIn, signInClient } from './support/accounts';

test.describe('when something does not answer', () => {
  let account: TestAccount;
  let workId: string;

  test.beforeEach(async ({ context, baseURL }) => {
    account = await createAccount('active');
    const { client } = await signInClient(account);
    const { data, error } = await client.rpc('create_edition', {
      entry: { work: { title: 'Il ramo che cede', authors: [{ name: 'Ada Muskio' }] }, edition: {} },
    });
    expect(error).toBeNull();
    workId = (data as { work_id: string }).work_id;
    await signIn(context, account, baseURL!);
  });
  test.afterEach(async () => {
    await deleteWork(workId);
    await deleteAccount(account);
  });

  test('a save without network keeps the page and what was written', async ({ page, context }) => {
    await page.goto(`/books/${workId}`);
    await page.getByRole('button', { name: 'Lo vorrei' }).click();
    const form = page.getByRole('form', { name: 'Lo vorrei' });
    const note = form.getByRole('textbox');
    await note.fill('Va bene anche usato');

    await context.setOffline(true);
    await form.getByRole('button', { name: 'Mettilo tra i desideri' }).click();
    await expect(form.getByRole('alert')).toHaveText('Non siamo riusciti a salvarlo. Riprova tra un momento.');
    await expect(note).toHaveValue('Va bene anche usato');

    await context.setOffline(false);
    await form.getByRole('button', { name: 'Mettilo tra i desideri' }).click();
    await expect(form).toHaveCount(0);
    await expect(page.getByText('Va bene anche usato')).toBeVisible();
  });

  test('an address that leads nowhere says so and leads back', async ({ page }) => {
    const response = await page.goto('/books/00000000-0000-4000-8000-000000000000');
    expect(response?.status()).toBe(404);
    await expect(page.getByRole('heading', { name: 'Sentiero sbagliato' })).toBeVisible();
    await page.getByRole('link', { name: 'Torna alla Tana' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'La tua Tana' })).toBeVisible();
  });
});
