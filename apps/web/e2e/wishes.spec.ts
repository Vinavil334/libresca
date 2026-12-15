import { expect, test } from '@playwright/test';

import { type TestAccount, createAccount, deleteAccount, deleteWork, signIn, signInClient } from './support/accounts';

/** A made-up word, so titles from parallel runs never match each other. */
const token = () => `desio${Math.random().toString(36).slice(2, 8)}`;

test.describe('wishes', () => {
  let ada: TestAccount;
  let bruno: TestAccount;
  const workIds: string[] = [];
  const titles = [`Seta ${token()}`, `Stoner ${token()}`, `Il barone ${token()}`];
  const brunoName = `Bruno Lichene ${token()}`;

  test.beforeEach(async () => {
    [ada, bruno] = await Promise.all([createAccount('active'), createAccount('active')]);
    const adaClient = (await signInClient(ada)).client;
    const brunoClient = (await signInClient(bruno)).client;
    expect(
      (await brunoClient.from('profiles').update({ display_name: brunoName }).eq('id', bruno.id)).error,
    ).toBeNull();
    expect((await adaClient.rpc('request_friendship', { target: bruno.id })).error).toBeNull();
    expect((await brunoClient.rpc('answer_friendship', { requester: ada.id, accept: true })).error).toBeNull();
    workIds.length = 0;
    for (const title of titles) {
      const { data, error } = await adaClient.rpc('create_edition', {
        entry: { work: { title, authors: [{ name: 'Ada Muskio' }] }, edition: { publisher: 'Sottobosco' } },
      });
      expect(error).toBeNull();
      workIds.push((data as { work_id: string }).work_id);
    }
    // Bruno also wishes for Stoner and Il barone, but he has already read Il barone.
    const [, stoner, barone] = workIds as [string, string, string];
    expect((await brunoClient.from('wishes').insert([{ work_id: stoner }, { work_id: barone }])).error).toBeNull();
    expect(
      (await brunoClient.from('readings').insert({ work_id: barone, status: 'read', finished_on: '2026-01-10' })).error,
    ).toBeNull();
  });
  test.afterEach(async () => {
    await Promise.all([ada, bruno].map(deleteAccount));
    await Promise.all(workIds.map(deleteWork));
  });

  test('a friend wishes for books and the other finds gift ideas without doubles', async ({ browser, baseURL }) => {
    const [seta] = workIds as [string, string, string];
    const brunoContext = await browser.newContext();
    await signIn(brunoContext, bruno, baseURL!);
    const brunoPage = await brunoContext.newPage();
    await brunoPage.goto(`/books/${seta}`);
    await brunoPage.getByRole('button', { name: 'Lo vorrei' }).click();
    const form = brunoPage.getByRole('form', { name: 'Lo vorrei' });
    await form.getByLabel('Una nota per chi ti fa un regalo').fill("L'edizione con la copertina rigida");
    await form.getByLabel('Ci tengo molto').check();
    await form.getByRole('button', { name: 'Mettilo tra i desideri' }).click();
    await expect(brunoPage.getByText('È tra i tuoi desideri. · ci tieni molto')).toBeVisible();

    // In his Tana, "Desideri" shows the wished books.
    await brunoPage.goto('/');
    await brunoPage.getByRole('button', { name: 'Desideri' }).first().click();
    await expect(brunoPage.getByRole('link', { name: new RegExp(titles[0]!) }).first()).toBeVisible();

    const adaContext = await browser.newContext();
    await signIn(adaContext, ada, baseURL!);
    const adaPage = await adaContext.newPage();
    await adaPage.goto(`/books/${seta}`);
    await expect(
      adaPage.getByRole('region', { name: 'Nel tuo Bosco' }).getByText("Lo desidera · un'idea per un regalo"),
    ).toBeVisible();

    await adaPage.goto(`/friends/${bruno.id}`);
    await adaPage.getByRole('link', { name: 'I suoi desideri' }).click();
    await expect(adaPage.getByText("L'edizione con la copertina rigida")).toBeVisible();
    for (const title of titles) await expect(adaPage.getByRole('link', { name: title })).toBeVisible();

    await adaPage.getByRole('link', { name: 'Idee regalo' }).click();
    await expect(adaPage.getByRole('heading', { name: `Un regalo per ${brunoName}`, level: 1 })).toBeVisible();
    const ideas = adaPage.getByRole('region', { name: 'I suoi desideri' });
    await expect(ideas.getByRole('link', { name: titles[0]! })).toBeVisible();
    await expect(ideas.getByText('ci tiene molto')).toBeVisible();
    await expect(ideas.getByRole('link', { name: titles[1]! })).toBeVisible();
    // He has already read Il barone: no doubles.
    await expect(ideas.getByRole('link', { name: titles[2]! })).toHaveCount(0);

    // The Micelio's log (F2.9): the ideas shown, then the one opened.
    await ideas.getByRole('link', { name: titles[0]! }).click();
    await expect(adaPage.getByRole('heading', { name: titles[0]!, level: 1 })).toBeVisible();
    const adaClient = (await signInClient(ada)).client;
    await expect(async () => {
      const { data } = await adaClient.from('reco_events').select('work_id, event, surface').eq('surface', 'gifts');
      expect(data?.filter((row) => row.event === 'shown')).toHaveLength(2);
      expect(data?.filter((row) => row.event === 'opened').map((row) => row.work_id)).toEqual([workIds[0]]);
    }).toPass();

    await Promise.all([adaContext, brunoContext].map((context) => context.close()));
  });
});
