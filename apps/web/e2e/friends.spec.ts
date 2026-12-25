import { expect, test } from '@playwright/test';

import { type TestAccount, createAccount, deleteAccount, signIn, signInClient } from './support/accounts';

const token = () => Math.random().toString(36).slice(2, 8);

/** Gives an account its own name and @handle, through its own session. */
async function rename(account: TestAccount, name: string, handle?: string) {
  const { client } = await signInClient(account);
  const { error } = await client
    .from('profiles')
    .update({ display_name: name, ...(handle ? { handle } : {}) })
    .eq('id', account.id);
  expect(error).toBeNull();
}

test.describe('the Bosco', () => {
  const accounts: TestAccount[] = [];
  test.afterEach(async () => {
    await Promise.all(accounts.splice(0).map(deleteAccount));
  });

  test('an invite lets a waiting account in and makes the two friends', async ({ browser, baseURL }) => {
    const ada = await createAccount('active');
    const bruno = await createAccount('pending');
    accounts.push(ada, bruno);
    const adaName = `Ada Muschio ${token()}`;
    const brunoName = `Bruno Lichene ${token()}`;
    await rename(ada, adaName);
    // A pending account still edits its own name.
    await rename(bruno, brunoName);

    const adaContext = await browser.newContext();
    await signIn(adaContext, ada, baseURL!);
    const adaPage = await adaContext.newPage();
    await adaPage.goto('/friends');
    await expect(adaPage.getByRole('heading', { level: 1, name: 'Il Bosco' })).toBeVisible();
    await expect(adaPage.getByText('Il Bosco è ancora silenzioso')).toBeVisible();
    await adaPage.getByRole('button', { name: 'Crea un invito' }).click();
    const link = adaPage.locator('code', { hasText: '/invite/' });
    await expect(link).toBeVisible();
    const path = (await link.textContent())!.trim();

    // A visitor sees who invites, and signs in with Google.
    const visitor = await browser.newPage();
    await visitor.goto(path);
    await expect(visitor.getByRole('heading', { name: `${adaName} ti apre la porta del suo Bosco` })).toBeVisible();
    await expect(visitor.getByRole('button', { name: 'Entra con Google' })).toBeVisible();
    await visitor.close();

    // Bruno, still waiting, joins.
    const brunoContext = await browser.newContext();
    await signIn(brunoContext, bruno, baseURL!);
    const brunoPage = await brunoContext.newPage();
    await brunoPage.goto('/');
    await expect(brunoPage).toHaveURL(/\/waiting$/);
    await brunoPage.goto(path);
    await brunoPage.getByRole('button', { name: `Entra nel Bosco di ${adaName}` }).click();
    await expect(brunoPage).toHaveURL(/\/friends\?joined=1$/);
    await expect(brunoPage.getByText('Ci sei: ora tu e chi ti ha invitato siete amici nel Bosco.')).toBeVisible();
    await expect(brunoPage.getByRole('region', { name: 'Il tuo Bosco' }).getByText(adaName)).toBeVisible();

    // The invite is spent, for Ada too.
    await adaPage.reload();
    await expect(adaPage.locator('code', { hasText: '/invite/' })).toHaveCount(0);
    await expect(adaPage.getByRole('region', { name: 'Il tuo Bosco' }).getByText(brunoName)).toBeVisible();
    const third = await browser.newPage();
    await third.goto(path);
    await expect(third.getByText('Questo invito è già stato usato')).toBeVisible();
    await third.close();

    await adaContext.close();
    await brunoContext.close();
  });

  test('someone already in the app is found by @handle and accepts the request', async ({ browser, baseURL }) => {
    const carla = await createAccount('active');
    const dario = await createAccount('active');
    accounts.push(carla, dario);
    const handle = `carla_${token()}`;
    const carlaName = `Carla Spora ${token()}`;
    const darioName = `Dario Ghianda ${token()}`;
    await rename(carla, carlaName, handle);
    await rename(dario, darioName);

    const darioContext = await browser.newContext();
    await signIn(darioContext, dario, baseURL!);
    const darioPage = await darioContext.newPage();
    await darioPage.goto('/friends');
    await darioPage.getByLabel('Nome o @nome').fill(`@${handle.toUpperCase()}`);
    await darioPage.getByRole('button', { name: 'Cerca', exact: true }).click();
    const result = darioPage.getByRole('list', { name: 'Cerca qualcuno' }).getByRole('listitem');
    await expect(result).toHaveCount(1);
    await expect(result.getByText(`@${handle}`)).toBeVisible();
    await result.getByRole('button', { name: "Chiedi l'amicizia" }).click();
    await expect(result.getByText('Richiesta mandata')).toBeVisible();
    await expect(darioPage.getByRole('region', { name: 'Aspettano una risposta' }).getByText(carlaName)).toBeVisible();

    const carlaContext = await browser.newContext();
    await signIn(carlaContext, carla, baseURL!);
    const carlaPage = await carlaContext.newPage();
    await carlaPage.goto('/friends');
    const knocking = carlaPage.getByRole('region', { name: 'Chi bussa' });
    await expect(knocking.getByText(darioName)).toBeVisible();
    await knocking.getByRole('button', { name: 'Accetta' }).click();
    await expect(carlaPage.getByRole('region', { name: 'Chi bussa' })).toHaveCount(0);
    const list = carlaPage.getByRole('region', { name: 'Il tuo Bosco' });
    await expect(list.getByText(darioName)).toBeVisible();
    await expect(carlaPage.getByRole('heading', { level: 1, name: 'Il Bosco' })).toBeVisible();

    // Ending it, from the friend's Tana, asks first; then nobody is left.
    await list.getByRole('link', { name: darioName }).click();
    await carlaPage.getByRole('button', { name: 'Togli dal Bosco' }).click();
    await carlaPage.getByRole('dialog').getByRole('button', { name: 'Togli dal Bosco' }).click();
    await expect(carlaPage).toHaveURL(/\/friends$/);
    await expect(carlaPage.getByRole('region', { name: 'Il tuo Bosco' })).toHaveCount(0);

    await darioContext.close();
    await carlaContext.close();
  });

  test('the bar keeps the Bosco lit on loans, and an invite can be copied by hand', async ({
    page,
    context,
    baseURL,
  }) => {
    const ada = await createAccount('active');
    try {
      await signIn(context, ada, baseURL!);
      await page.goto('/loans');
      const bar = page.getByRole('navigation', { name: 'Navigazione' });
      await expect(bar.getByRole('link', { name: 'Bosco', exact: true })).toHaveAttribute('aria-current', 'page');

      await page.addInitScript(() => {
        Object.defineProperty(navigator, 'share', { value: undefined });
        Object.defineProperty(navigator, 'clipboard', { value: undefined });
      });
      await page.goto('/friends');
      await page.getByRole('button', { name: 'Crea un invito' }).click();
      await page.getByRole('button', { name: 'Copia il link' }).click();
      await expect(page.getByText('La copia non è riuscita')).toBeVisible();
      await expect(page.locator('code', { hasText: `${new URL(baseURL!).origin}/invite/` })).toBeVisible();
    } finally {
      await deleteAccount(ada);
    }
  });

  test('the handle is set from the "Tu" page', async ({ page, context, baseURL }) => {
    const elsa = await createAccount('active');
    accounts.push(elsa);
    await signIn(context, elsa, baseURL!);
    await page.goto('/me');
    const section = page.getByRole('region', { name: 'Il tuo @nome' });
    await expect(section.getByLabel('@nome')).toHaveValue('agata_funghetti');
    await section.getByLabel('@nome').fill('no.dots');
    await section.getByRole('button', { name: 'Salva' }).click();
    await expect(section.getByRole('alert')).toHaveText('Solo lettere minuscole senza accenti, numeri e _.');
    const handle = `elsa_${token()}`;
    await section.getByLabel('@nome').fill(`@${handle}`);
    await section.getByRole('button', { name: 'Salva' }).click();
    await expect(section.getByRole('status')).toHaveText(`Salvato: ora ti trovano come @${handle}.`);
  });
});
