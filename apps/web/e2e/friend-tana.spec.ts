import { expect, test } from '@playwright/test';

import { type TestAccount, createAccount, deleteAccount, deleteWork, signIn, signInClient } from './support/accounts';

/** A made-up word, so titles from parallel runs never match each other. */
const token = () => `spora${Math.random().toString(36).slice(2, 8)}`;

test.describe("a friend's Tana", () => {
  let ada: TestAccount;
  let bruno: TestAccount;
  let carla: TestAccount;
  const works: string[] = [];
  const shared = `Il sentiero condiviso ${token()}`;
  const hidden = `Il quaderno segreto ${token()}`;
  const adaName = `Ada Muschio ${token()}`;

  test.beforeEach(async () => {
    [ada, bruno, carla] = await Promise.all([
      createAccount('active'),
      createAccount('active'),
      createAccount('active'),
    ]);
    const adaClient = (await signInClient(ada)).client;
    const brunoClient = (await signInClient(bruno)).client;
    expect((await adaClient.from('profiles').update({ display_name: adaName }).eq('id', ada.id)).error).toBeNull();
    expect((await adaClient.rpc('request_friendship', { target: bruno.id })).error).toBeNull();
    expect((await brunoClient.rpc('answer_friendship', { requester: ada.id, accept: true })).error).toBeNull();

    const add = async (title: string) => {
      const { data, error } = await adaClient.rpc('create_edition', {
        entry: { work: { title, authors: [{ name: 'Ada Muskio' }] }, edition: { publisher: 'Sottobosco' } },
      });
      expect(error).toBeNull();
      const ids = data as { work_id: string; edition_id: string };
      works.push(ids.work_id);
      return ids;
    };
    const open = await add(shared);
    const secret = await add(hidden);
    // Ada shares one book, lent and read with four mushrooms, and keeps the other to herself.
    expect(
      (await adaClient.from('copies').insert({ edition_id: open.edition_id, notes: 'Dedica privata' })).error,
    ).toBeNull();
    expect(
      (
        await adaClient
          .from('readings')
          .insert({ work_id: open.work_id, status: 'read', finished_on: '2025-06-01', rating_quarter: 16 })
      ).error,
    ).toBeNull();
    expect(
      (await adaClient.from('copies').insert({ edition_id: secret.edition_id, visibility: 'private' })).error,
    ).toBeNull();
    // Bruno owns and has read the shared book too.
    expect((await brunoClient.from('copies').insert({ edition_id: open.edition_id })).error).toBeNull();
    expect(
      (await brunoClient.from('readings').insert({ work_id: open.work_id, status: 'read', finished_on: '2025-07-01' }))
        .error,
    ).toBeNull();
  });
  test.afterEach(async () => {
    await Promise.all(works.splice(0).map(deleteWork));
    await Promise.all([ada, bruno, carla].map(deleteAccount));
  });

  test('a friend sees only what is shared, with what the two have in common', async ({ page, context, baseURL }) => {
    await signIn(context, bruno, baseURL!);
    await page.goto('/friends');
    await page.getByRole('link', { name: adaName, exact: true }).click();

    await expect(page.getByRole('heading', { level: 1, name: `La Tana di ${adaName}` })).toBeVisible();
    await expect(page.getByText(/^1 libro · nel tuo Bosco da /)).toBeVisible();
    await expect(page.getByText("1 libro l'avete letto tutti e due.")).toBeVisible();
    const row = page.getByRole('link', { name: new RegExp(shared) });
    await expect(row).toBeVisible();
    await expect(row.getByText("Ada Muskio · ce l'hai anche tu")).toBeVisible();
    await expect(page.getByText(hidden)).toHaveCount(0);
    await expect(page.getByText('Dedica privata')).toHaveCount(0);

    await page.getByRole('button', { name: "Non ce l'hai" }).click();
    await expect(page.getByText('Nessun libro con questi filtri.')).toBeVisible();
    await page.getByRole('button', { name: 'Togli i filtri' }).click();
    await page.getByRole('button', { name: 'Si può prestare' }).click();
    await expect(row).toBeVisible();
    await expect(page.getByText(`Vedi solo quello che ${adaName} condivide con gli amici.`)).toBeVisible();
  });

  test('someone who is not a friend finds nothing', async ({ page, context, baseURL }) => {
    await signIn(context, carla, baseURL!);
    const response = await page.goto(`/friends/${ada.id}`);
    expect(response?.status()).toBe(404);
    await expect(page.getByText(shared)).toHaveCount(0);
  });
});
