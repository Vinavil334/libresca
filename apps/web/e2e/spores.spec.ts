import { expect, test } from '@playwright/test';

import { type TestAccount, createAccount, deleteAccount, deleteWork, signIn, signInClient } from './support/accounts';

/** A made-up word, so titles from parallel runs never match each other. */
const token = () => `spora${Math.random().toString(36).slice(2, 8)}`;

test.describe('spores', () => {
  let ada: TestAccount;
  let bruno: TestAccount;
  let carla: TestAccount;
  let workId: string;
  const title = `Stoner del sottobosco ${token()}`;
  const adaName = `Ada Muschio ${token()}`;
  const brunoName = `Bruno Lichene ${token()}`;
  const carlaName = `Carla Felce ${token()}`;

  test.beforeEach(async () => {
    [ada, bruno, carla] = await Promise.all([
      createAccount('active'),
      createAccount('active'),
      createAccount('active'),
    ]);
    const clients = await Promise.all([ada, bruno, carla].map(async (account) => (await signInClient(account)).client));
    const [adaClient, brunoClient, carlaClient] = clients as [
      (typeof clients)[number],
      (typeof clients)[number],
      (typeof clients)[number],
    ];
    for (const [client, account, name] of [
      [adaClient, ada, adaName],
      [brunoClient, bruno, brunoName],
      [carlaClient, carla, carlaName],
    ] as const) {
      expect((await client.from('profiles').update({ display_name: name }).eq('id', account.id)).error).toBeNull();
    }
    for (const [client, friend] of [
      [brunoClient, bruno],
      [carlaClient, carla],
    ] as const) {
      expect((await adaClient.rpc('request_friendship', { target: friend.id })).error).toBeNull();
      expect((await client.rpc('answer_friendship', { requester: ada.id, accept: true })).error).toBeNull();
    }
    const { data, error } = await adaClient.rpc('create_edition', {
      entry: { work: { title, authors: [{ name: 'Ada Muskio' }] }, edition: { publisher: 'Sottobosco' } },
    });
    expect(error).toBeNull();
    workId = (data as { work_id: string }).work_id;
    // Carla already has the book: the sheet says so beside her name.
    const edition = (data as { edition_id: string }).edition_id;
    expect((await carlaClient.from('copies').insert({ edition_id: edition })).error).toBeNull();
  });
  test.afterEach(async () => {
    await deleteWork(workId);
    await Promise.all([ada, bruno, carla].map(deleteAccount));
  });

  test('a friend recommends a book, one saves it, reads it and thanks, the other passes', async ({
    browser,
    baseURL,
  }) => {
    const adaContext = await browser.newContext();
    await signIn(adaContext, ada, baseURL!);
    const adaPage = await adaContext.newPage();
    await adaPage.goto(`/books/${workId}`);
    await adaPage.getByRole('button', { name: 'Manda una spora' }).click();
    const sheet = adaPage.getByRole('form', { name: 'Manda una spora' });
    await expect(sheet.getByText("ce l'ha")).toBeVisible();
    await sheet.locator('label').filter({ hasText: brunoName }).click();
    await expect(sheet.getByRole('checkbox', { name: new RegExp(brunoName) })).toBeChecked();
    await sheet.locator('label').filter({ hasText: carlaName }).click();
    await expect(sheet.getByRole('checkbox', { name: new RegExp(carlaName) })).toBeChecked();
    await sheet.getByLabel('Perché dovrebbe leggerlo?').fill('Un professore e la sua vita quieta: ti piacerà.');
    await sheet.getByRole('button', { name: `Manda a ${brunoName} e ${carlaName}` }).click();
    await expect(adaPage.getByText('2 spore mandate.')).toBeVisible();

    // Bruno finds it in the Micelio and puts it in the Dispensa.
    const brunoContext = await browser.newContext();
    await signIn(brunoContext, bruno, baseURL!);
    const brunoPage = await brunoContext.newPage();
    await brunoPage.goto('/');
    await brunoPage.getByRole('link', { name: 'Micelio' }).first().click();
    await expect(brunoPage.getByText('Un amico ti ha mandato una spora nuova.')).toBeVisible();
    await brunoPage.getByRole('link', { name: 'Tutte le spore' }).click();
    await expect(brunoPage.getByRole('heading', { name: 'Spore', level: 1 })).toBeVisible();
    const ticket = brunoPage.getByRole('article').filter({ hasText: `Una spora da ${adaName}` });
    await expect(ticket.getByText('Un professore e la sua vita quieta: ti piacerà.')).toBeVisible();
    await expect(ticket.getByText(carlaName)).toHaveCount(0);
    await ticket.getByRole('button', { name: 'Mettilo in Dispensa' }).click();
    await expect(
      brunoPage.getByRole('region', { name: 'In Dispensa' }).getByRole('link', { name: title }),
    ).toBeVisible();

    // He finishes it from the book page; the spore follows and asks for a thank-you.
    const brunoClient = (await signInClient(bruno)).client;
    expect(
      (await brunoClient.from('readings').update({ status: 'read' }).eq('work_id', workId).eq('user_id', bruno.id))
        .error,
    ).toBeNull();
    await brunoPage.reload();
    const finished = brunoPage.getByRole('region', { name: `Hai finito «${title}»` });
    await expect(finished.getByText(`Era una spora di ${adaName}`)).toBeVisible();
    await finished.getByRole('button', { name: "Di' grazie" }).click();
    await finished.getByLabel(`Due righe per ${adaName}, se vuoi`).fill('Bellissimo, grazie davvero.');
    await finished.getByRole('button', { name: 'Manda il grazie' }).click();
    await expect(brunoPage.getByRole('region', { name: 'Lette' }).getByText('Letta · grazie detto')).toBeVisible();

    // Carla says it is not for her, on the book page.
    const carlaContext = await browser.newContext();
    await signIn(carlaContext, carla, baseURL!);
    const carlaPage = await carlaContext.newPage();
    await carlaPage.goto(`/books/${workId}`);
    const carlaTicket = carlaPage.getByRole('article').filter({ hasText: `Una spora da ${adaName}` });
    await carlaTicket.getByRole('button', { name: 'Non fa per me' }).click();
    await expect(carlaTicket.getByText("Messa da parte. Chi te l'ha mandata non lo sa.")).toBeVisible();

    // Ada sees Bruno's thanks, and Carla's spore only as received.
    await adaPage.goto('/spores?side=sent');
    const toBruno = adaPage.getByRole('listitem').filter({ hasText: `A ${brunoName}` });
    await expect(toBruno.getByText('Bellissimo, grazie davvero.')).toBeVisible();
    await expect(toBruno.locator('[aria-current="step"]')).toHaveText('Grazie');
    const toCarla = adaPage.getByRole('listitem').filter({ hasText: `A ${carlaName}` });
    await expect(toCarla.locator('[aria-current="step"]')).toHaveText('Ricevuta');
    await expect(adaPage.getByText('Messa da parte')).toHaveCount(0);

    await Promise.all([adaContext, brunoContext, carlaContext].map((context) => context.close()));
  });
});
