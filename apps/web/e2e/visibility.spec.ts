import { expect, test } from '@playwright/test';

import { type TestAccount, createAccount, deleteAccount, deleteWork, signIn, signInClient } from './support/accounts';

/** A made-up word, so titles from parallel runs never match each other. */
const token = () => `spora${Math.random().toString(36).slice(2, 8)}`;

test.describe('who sees what', () => {
  let ada: TestAccount;
  let bruno: TestAccount;
  let workId: string;

  test.beforeEach(async () => {
    ada = await createAccount('active');
    bruno = await createAccount('active');
    const adaClient = (await signInClient(ada)).client;
    const brunoClient = (await signInClient(bruno)).client;
    expect((await adaClient.rpc('request_friendship', { target: bruno.id })).error).toBeNull();
    expect((await brunoClient.rpc('answer_friendship', { requester: ada.id, accept: true })).error).toBeNull();
    const { data, error } = await adaClient.rpc('create_edition', {
      entry: {
        work: { title: `Il diario del muschio ${token()}`, authors: [{ name: 'Ada Muskio' }] },
        edition: { publisher: 'Edizioni Sottobosco', published_year: 2021 },
      },
    });
    expect(error).toBeNull();
    workId = (data as { work_id: string }).work_id;
  });
  test.afterEach(async () => {
    await deleteWork(workId);
    await deleteAccount(ada);
    await deleteAccount(bruno);
  });

  test('a copy for friends counts in the Bosco, one only for its owner does not', async ({ browser, baseURL }) => {
    const adaContext = await browser.newContext();
    await signIn(adaContext, ada, baseURL!);
    const page = await adaContext.newPage();

    // "Tu": the default for new books starts with friends.
    await page.goto('/me');
    const sharing = page.getByRole('region', { name: 'Chi vede cosa' });
    await expect(sharing.getByRole('button', { name: 'I tuoi amici' })).toHaveAttribute('aria-pressed', 'true');
    await expect(sharing.getByRole('switch', { name: 'I miei libri aiutano i consigli agli amici' })).toBeChecked();

    await page.goto(`/books/${workId}`);
    const copies = page.getByRole('region', { name: "Ce l'hai" });
    await copies.getByRole('button', { name: "Ce l'ho" }).click();
    await expect(copies.getByRole('radio', { name: /I tuoi amici/ })).toBeChecked();
    await copies.getByRole('button', { name: 'Mettila nella Tana' }).click();
    await expect(copies.getByText('Si può prestare', { exact: true })).toBeVisible();

    const brunoContext = await browser.newContext();
    await signIn(brunoContext, bruno, baseURL!);
    const brunoPage = await brunoContext.newPage();
    await brunoPage.goto('/friends');
    const bosco = brunoPage.getByRole('region', { name: 'Il tuo Bosco' });
    await expect(bosco.getByText(/1 libro$/)).toBeVisible();

    // "Solo tu" turns lending off and hides the copy from Bruno.
    await copies.getByRole('button', { name: 'Modifica' }).click();
    await copies.getByRole('radio', { name: /Solo tu/ }).check();
    await expect(copies.getByLabel('Si può prestare')).toBeDisabled();
    await expect(copies.getByText('Con «Solo tu» nessuno può chiedertela in prestito.')).toBeVisible();
    await copies.getByRole('button', { name: 'Salva' }).click();
    await expect(copies.getByText('Solo tu · Non la presti')).toBeVisible();

    await brunoPage.reload();
    await expect(bosco.getByText(/nessun libro da vedere$/)).toBeVisible();

    // A new default applies to the next books, and survives a reload.
    await page.goto('/me');
    await sharing.getByRole('button', { name: 'Solo tu' }).click();
    await expect(sharing.getByRole('button', { name: 'Solo tu' })).toHaveAttribute('aria-pressed', 'true');
    await page.waitForLoadState('networkidle');
    await page.reload();
    await expect(sharing.getByRole('button', { name: 'Solo tu' })).toHaveAttribute('aria-pressed', 'true');

    await page.goto(`/books/${workId}`);
    await page.getByRole('button', { name: "L'ho già letto" }).click();
    const sheet = page.getByRole('dialog');
    await expect(sheet.getByRole('radio', { name: /Solo tu/ })).toBeChecked();
    await sheet.getByRole('radio', { name: /I tuoi amici/ }).check();
    await sheet.getByRole('button', { name: 'Salva la lettura' }).click();
    await expect(sheet).toBeHidden();
    // The save may still be landing when Bruno looks: he reloads until it shows.
    await expect(async () => {
      await brunoPage.reload();
      await expect(bosco.getByText(/1 libro$/)).toBeVisible({ timeout: 1_000 });
    }).toPass();

    await adaContext.close();
    await brunoContext.close();
  });
});
