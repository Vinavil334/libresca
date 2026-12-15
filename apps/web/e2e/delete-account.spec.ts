import { expect, test } from '@playwright/test';

import { type TestAccount, accountExists, createAccount, deleteAccount, signIn } from './support/accounts';

test.describe('delete account', () => {
  let account: TestAccount;

  test.beforeEach(async () => {
    account = await createAccount('active');
  });
  test.afterEach(async () => {
    // Already gone when the test passes; the call just finds nobody.
    await deleteAccount(account);
  });

  test('asks first, then deletes the account and leaves for the login page', async ({ context, page, baseURL }) => {
    await signIn(context, account, baseURL!);
    await page.goto('/me');

    await page.getByRole('button', { name: "Elimina l'account" }).click();
    const sheet = page.getByRole('dialog', { name: "Eliminare l'account per sempre?" });
    await expect(sheet.getByText('Spariscono Tana, letture, prestiti e spore.', { exact: false })).toBeVisible();
    await sheet.getByRole('button', { name: 'Ci ripenso' }).click();
    await expect(sheet).toBeHidden();
    expect(await accountExists(account)).toBe(true);

    await page.getByRole('button', { name: "Elimina l'account" }).click();
    await page.getByRole('button', { name: 'Elimina per sempre' }).click();
    await expect(page).toHaveURL(/\/login\?bye=1$/);
    await expect(page.getByText("Il tuo account non c'è più", { exact: false })).toBeVisible();
    expect(await accountExists(account)).toBe(false);

    // The session went with it: the Tana asks to sign in again.
    await page.goto('/');
    await expect(page).toHaveURL(/\/login/);
  });
});
