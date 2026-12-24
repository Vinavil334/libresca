import { expect, test } from '@playwright/test';

import { type TestAccount, createAccount, deleteAccount, deleteWork, signIn, signInClient } from './support/accounts';

/** A made-up word, so titles from parallel runs never match each other. */
const token = () => `spora${Math.random().toString(36).slice(2, 8)}`;

test.describe('loans', () => {
  let ada: TestAccount;
  let bruno: TestAccount;
  let workId: string;
  const title = `Seta del sottobosco ${token()}`;
  const adaName = `Ada Muschio ${token()}`;
  const brunoName = `Bruno Lichene ${token()}`;

  test.beforeEach(async () => {
    [ada, bruno] = await Promise.all([createAccount('active'), createAccount('active')]);
    const adaClient = (await signInClient(ada)).client;
    const brunoClient = (await signInClient(bruno)).client;
    expect((await adaClient.from('profiles').update({ display_name: adaName }).eq('id', ada.id)).error).toBeNull();
    expect(
      (await brunoClient.from('profiles').update({ display_name: brunoName }).eq('id', bruno.id)).error,
    ).toBeNull();
    expect((await adaClient.rpc('request_friendship', { target: bruno.id })).error).toBeNull();
    expect((await brunoClient.rpc('answer_friendship', { requester: ada.id, accept: true })).error).toBeNull();
    const { data, error } = await adaClient.rpc('create_edition', {
      entry: { work: { title, authors: [{ name: 'Ada Muskio' }] }, edition: { publisher: 'Sottobosco' } },
    });
    expect(error).toBeNull();
    const ids = data as { work_id: string; edition_id: string };
    workId = ids.work_id;
    expect((await adaClient.from('copies').insert({ edition_id: ids.edition_id })).error).toBeNull();
  });
  test.afterEach(async () => {
    await deleteWork(workId);
    await Promise.all([ada, bruno].map(deleteAccount));
  });

  test('a friend asks, the owner lends, reminds once and gets it back', async ({ browser, baseURL }) => {
    const brunoContext = await browser.newContext();
    await signIn(brunoContext, bruno, baseURL!);
    const brunoPage = await brunoContext.newPage();
    await brunoPage.goto(`/books/${workId}`);
    const bosco = brunoPage.getByRole('region', { name: 'Nel tuo Bosco' });
    await bosco.getByRole('button', { name: `Chiedilo a ${adaName}` }).click();
    await bosco.getByLabel(`Due righe per ${adaName}`).fill('Me lo presti per le vacanze?');
    await bosco.getByRole('button', { name: 'Manda la richiesta' }).click();
    // The page refreshes with the request in place of the button.
    await expect(bosco.getByText(`L'hai chiesto a ${adaName}: aspetta la risposta in Prestiti.`)).toBeVisible();

    const adaContext = await browser.newContext();
    await signIn(adaContext, ada, baseURL!);
    const adaPage = await adaContext.newPage();
    await adaPage.goto('/friends');
    await expect(adaPage.getByText('Un amico bussa alla tana: ti chiede un libro.')).toBeVisible();
    await adaPage.getByRole('link', { name: 'Rispondi' }).click();
    const requests = adaPage.getByRole('region', { name: 'Bussano alla tana' });
    await expect(requests.getByText(`${brunoName} bussa alla tana`)).toBeVisible();
    await expect(requests.getByText('Me lo presti per le vacanze?')).toBeVisible();
    await requests.getByRole('radio', { name: 'Fra un mese' }).check();
    await requests.getByRole('button', { name: `Prestalo a ${brunoName}` }).click();

    const toHandOver = adaPage.getByRole('region', { name: 'Da consegnare' });
    await expect(toHandOver.getByText(`Da consegnare a ${brunoName}`)).toBeVisible();
    await toHandOver.getByRole('button', { name: "L'ho dato" }).click();

    const travelling = adaPage.getByRole('region', { name: 'In viaggio' });
    await expect(travelling.getByText(`In viaggio da ${brunoName}`)).toBeVisible();
    await travelling.getByRole('button', { name: `Ricordalo a ${brunoName}` }).click();
    await expect(travelling.getByText(/^Gliel'hai ricordato il /)).toBeVisible();
    await expect(travelling.getByRole('button', { name: `Ricordalo a ${brunoName}` })).toHaveCount(0);

    // Bruno has it, with the reminder, and sees that it is with him on the book page.
    await brunoPage.goto('/loans?side=borrowed');
    await expect(brunoPage.getByText(`Ce l'hai da ${adaName}`)).toBeVisible();
    await expect(brunoPage.getByText(`${adaName} ti scrive: «Come va con ${title}? Nessuna fretta.»`)).toBeVisible();
    await brunoPage.goto(`/books/${workId}`);
    await expect(bosco.getByText(`Ce l'hai tu, in prestito da ${adaName}.`)).toBeVisible();

    await travelling.getByRole('button', { name: 'È tornato' }).click();
    await expect(adaPage.getByRole('region', { name: 'Tornati a casa · 1 libro' })).toBeVisible();

    await adaContext.close();
    await brunoContext.close();
  });

  test('the owner notes a loan to someone outside the app', async ({ page, context, baseURL }) => {
    await signIn(context, ada, baseURL!);
    await page.goto(`/books/${workId}`);
    const copies = page.getByRole('region', { name: "Ce l'hai" });
    await copies.getByRole('button', { name: 'Prestalo a qualcuno' }).click();
    await copies.getByRole('radio', { name: 'Qualcun altro' }).check();
    await copies.getByRole('button', { name: 'Segna il prestito' }).click();
    await expect(copies.getByText('Scegli un amico o scrivi un nome.')).toBeVisible();
    await copies.getByLabel('Come si chiama?').fill('Sara');
    await copies.getByLabel("Gliel'hai dato il").fill('2026-01-10');
    await copies.getByRole('button', { name: 'Segna il prestito' }).click();
    await expect(copies.getByText(/^È da Sara/)).toBeVisible();

    await copies.getByRole('button', { name: 'È tornato' }).click();
    await expect(copies.getByText(/^È già stato da Sara, nel \d{4}\.$/)).toBeVisible();
    await expect(copies.getByRole('button', { name: 'Prestalo a qualcuno' })).toBeVisible();
  });

  test('a copy already lent cannot be promised twice, and removing it says who has it', async ({
    page,
    context,
    baseURL,
  }) => {
    const adaClient = (await signInClient(ada)).client;
    const brunoClient = (await signInClient(bruno)).client;
    const { data: copy } = await adaClient.from('copies').select('id').single();
    expect((await brunoClient.rpc('request_loan', { copy: copy!.id })).error).toBeNull();
    expect((await adaClient.rpc('lend_copy', { copy: copy!.id, borrower_name: 'Zia Pina' })).error).toBeNull();

    await signIn(context, ada, baseURL!);
    await page.goto('/loans');
    const requests = page.getByRole('region', { name: 'Bussano alla tana' });
    await requests.getByRole('button', { name: `Prestalo a ${brunoName}` }).click();
    await expect(requests.getByRole('alert')).toHaveText(
      'Questa copia è già in viaggio da qualcun altro. Quando torna, potrai rispondere di sì.',
    );

    await page.goto(`/books/${workId}`);
    await page.getByRole('button', { name: 'Togli dalla Tana' }).click();
    await expect(page.getByText(/^Questa copia è da Zia Pina\./)).toBeVisible();
  });
});
