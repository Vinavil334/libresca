import it from '@libresca/i18n/messages/it.json' with { type: 'json' };
import { type Page, expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';

import { createAccount, deleteAccount, deleteAccountByEmail, signIn, signInClient } from './support/accounts';
import { emailLink } from './support/mail';

const { login } = it;
const confirmSubject = 'Conferma la tua email per Libresca';
const recoverySubject = 'Scegli una nuova password per Libresca';

async function fillSignUp(page: Page, name: string, email: string, password: string) {
  await page.getByLabel(login.fields.name).fill(name);
  await page.getByLabel(login.fields.email, { exact: true }).fill(email);
  await page.getByLabel(login.fields.newPassword).fill(password);
  await page.getByRole('button', { name: login.signUp.submit }).click();
}

async function fillSignIn(page: Page, email: string, password: string) {
  await page.getByLabel(login.fields.email, { exact: true }).fill(email);
  await page.getByLabel(login.fields.password, { exact: true }).fill(password);
  await page.getByRole('button', { name: login.signIn.submit }).click();
}

test('someone signs up by email, confirms, and signs in again with the password', async ({ page, request }) => {
  const email = `e2e-${randomUUID()}@example.com`;
  const password = 'funghi e muschio';
  try {
    await page.goto('/login');
    await page.getByRole('link', { name: login.signIn.create }).click();
    await expect(page).toHaveURL(/\/login\/new$/);
    await page.getByRole('button', { name: login.signUp.submit }).click();
    await expect(page.getByText(login.issues.name.required)).toBeVisible();
    await expect(page.getByText(login.issues.email.required)).toBeVisible();

    await fillSignUp(page, 'Nìna Felce', email, password);
    await expect(page.getByRole('heading', { name: login.signUp.sentTitle })).toBeVisible();

    // Not before the confirmation, which arrives again.
    await page.getByRole('link', { name: login.forgot.back }).click();
    await fillSignIn(page, email, password);
    await expect(page.getByText(login.signIn.results.unconfirmed)).toBeVisible();

    const link = await emailLink(request, email, confirmSubject);
    // Opening the link is not enough to use it: mail scanners do it too.
    await request.get(link);
    await page.goto(link);
    await page.getByRole('button', { name: login.confirm.email.submit }).click();
    // Sign-up is open (F5.10): no invite needed.
    await expect(page.getByRole('heading', { level: 1, name: it.tana.title })).toBeVisible();
    await expect(page).toHaveURL(/\/$/);

    await page.goto('/me');
    await expect(page.getByText('Ciao, Nìna Felce')).toBeVisible();
    await page.getByRole('button', { name: it.auth.signOut }).click();
    await expect(page).toHaveURL(/\/login$/);
    await fillSignIn(page, email, 'un’altra password');
    await expect(page.getByText(login.signIn.results.wrong)).toBeVisible();
    await fillSignIn(page, email, password);
    await expect(page.getByRole('heading', { level: 1, name: it.tana.title })).toBeVisible();

    // The link worked once.
    await page.goto('/me');
    await page.getByRole('button', { name: it.auth.signOut }).click();
    await page.goto(link);
    await page.getByRole('button', { name: login.confirm.email.submit }).click();
    await expect(page.getByText(login.confirm.results.expired)).toBeVisible();
  } finally {
    await deleteAccountByEmail(email);
  }
});

test('an invited person signs up by email and finds the invite again on another device', async ({
  page,
  browser,
  request,
  baseURL,
}) => {
  const host = await createAccount('active');
  const email = `e2e-${randomUUID()}@example.com`;
  try {
    const { client } = await signInClient(host);
    const hostContext = await browser.newContext();
    await signIn(hostContext, host, baseURL!);
    const hostPage = await hostContext.newPage();
    await hostPage.goto('/friends');
    await hostPage.getByRole('button', { name: 'Crea un invito' }).click();
    const invite = (await hostPage.locator('code', { hasText: '/invite/' }).textContent())!.trim();
    await hostContext.close();
    await client.auth.signOut();

    await page.goto(invite);
    await page.getByRole('button', { name: it.invite.email }).click();
    await expect(page).toHaveURL(/\/login\/new$/);
    await fillSignUp(page, 'Nina Felce', email, 'funghi e muschio');
    await expect(page.getByRole('heading', { name: login.signUp.sentTitle })).toBeVisible();

    // The email is opened elsewhere, without the cookies of the sign-up.
    const other = await browser.newContext({ baseURL });
    const otherPage = await other.newPage();
    await otherPage.goto(await emailLink(request, email, confirmSubject));
    await otherPage.getByRole('button', { name: login.confirm.email.submit }).click();
    await otherPage.getByRole('button', { name: /^Entra nel Bosco di/ }).click();
    await expect(otherPage).toHaveURL(/\/friends\?joined=1$/);
    await other.close();
  } finally {
    await deleteAccountByEmail(email);
    await deleteAccount(host);
  }
});

test('a forgotten password is replaced through the email', async ({ page, request }) => {
  const account = await createAccount('active');
  try {
    await page.goto('/login');
    await page.getByRole('link', { name: login.signIn.forgot }).click();
    await expect(page).toHaveURL(/\/login\/forgot$/);
    await page.getByLabel(login.fields.email, { exact: true }).fill(account.email);
    await page.getByRole('button', { name: login.forgot.submit }).click();
    await expect(page.getByRole('heading', { name: login.forgot.sentTitle })).toBeVisible();

    await page.goto(await emailLink(request, account.email, recoverySubject));
    await page.getByRole('button', { name: login.confirm.recovery.submit }).click();
    await expect(page).toHaveURL(/\/auth\/password$/);

    const field = page.getByLabel(login.fields.newPassword);
    await field.fill('corta');
    await page.getByRole('button', { name: login.newPassword.submit }).click();
    await expect(page.getByText('Almeno 8 caratteri.')).toBeVisible();
    await field.fill(account.password);
    await page.getByRole('button', { name: login.newPassword.submit }).click();
    await expect(page.getByText(login.newPassword.results.same_password)).toBeVisible();
    await field.fill('una chiave nuova');
    await page.getByRole('button', { name: login.newPassword.submit }).click();
    await expect(page.getByRole('heading', { level: 1, name: it.tana.title })).toBeVisible();

    await signInClient({ ...account, password: 'una chiave nuova' });
    await expect(signInClient(account)).rejects.toThrow();
  } finally {
    await deleteAccount(account);
  }
});

test('the pages of the emails explain a broken link and need a session', async ({ page }) => {
  await page.goto('/auth/confirm');
  await expect(page.getByText(login.confirm.broken)).toBeVisible();
  await page.goto('/auth/password');
  await expect(page).toHaveURL(/\/login\/forgot$/);
});
