import { expect, test } from '@playwright/test';

import { type TestAccount, createAccount, deleteAccount, deleteWork, signIn, signInClient } from './support/accounts';

/** A made-up word, so titles from parallel runs never match each other. */
const token = () => `spora${Math.random().toString(36).slice(2, 8)}`;

test.describe('who has it, in the Bosco', () => {
  let ada: TestAccount;
  let luca: TestAccount;
  let bruno: TestAccount;
  let workId: string;
  const word = token();
  const title = `Il fungo viaggiatore ${word}`;
  const adaName = `Ada Muschio ${token()}`;
  const lucaName = `Luca Lichene ${token()}`;

  test.beforeEach(async () => {
    [ada, luca, bruno] = await Promise.all([createAccount('active'), createAccount('active'), createAccount('active')]);
    const adaClient = (await signInClient(ada)).client;
    const lucaClient = (await signInClient(luca)).client;
    const brunoClient = (await signInClient(bruno)).client;
    expect((await adaClient.from('profiles').update({ display_name: adaName }).eq('id', ada.id)).error).toBeNull();
    expect((await lucaClient.from('profiles').update({ display_name: lucaName }).eq('id', luca.id)).error).toBeNull();
    for (const [client, id] of [
      [adaClient, ada.id],
      [lucaClient, luca.id],
    ] as const) {
      expect((await client.rpc('request_friendship', { target: bruno.id })).error).toBeNull();
      expect((await brunoClient.rpc('answer_friendship', { requester: id, accept: true })).error).toBeNull();
    }
    const { data, error } = await adaClient.rpc('create_edition', {
      entry: { work: { title, authors: [{ name: 'Ada Muskio' }] }, edition: { publisher: 'Sottobosco' } },
    });
    expect(error).toBeNull();
    const ids = data as { work_id: string; edition_id: string };
    workId = ids.work_id;
    // Ada lends it and has read it; Luca keeps his copy to himself and is reading it for friends.
    expect((await adaClient.from('copies').insert({ edition_id: ids.edition_id })).error).toBeNull();
    expect(
      (
        await adaClient.from('readings').insert({
          work_id: workId,
          status: 'read',
          finished_on: '2025-05-01',
          rating_quarter: 18,
          review: 'Un viaggio sotto terra.\nDa rileggere.',
        })
      ).error,
    ).toBeNull();
    expect(
      (await lucaClient.from('copies').insert({ edition_id: ids.edition_id, visibility: 'private' })).error,
    ).toBeNull();
    expect((await lucaClient.from('readings').insert({ work_id: workId, status: 'reading' })).error).toBeNull();
  });
  test.afterEach(async () => {
    await deleteWork(workId);
    await Promise.all([ada, luca, bruno].map(deleteAccount));
  });

  test('the book page shows who can lend it, then who is reading it', async ({ page, context, baseURL }) => {
    await signIn(context, bruno, baseURL!);
    await page.goto(`/books/${workId}`);
    const bosco = page.getByRole('region', { name: 'Nel tuo Bosco' });
    await expect(bosco.getByRole('link', { name: `Ce l'ha ${adaName}` })).toBeVisible();
    await expect(bosco.getByText('Si può prestare · è a casa sua')).toBeVisible();
    await expect(bosco.getByText('Un viaggio sotto terra.', { exact: true })).toBeVisible();
    await expect(bosco.getByText('Da rileggere.')).toHaveCount(0);
    // Luca's copy is his only: he shows up as a reader, not as an owner.
    const luca = bosco.getByRole('listitem').filter({ hasText: lucaName });
    await expect(luca.getByText('In lettura')).toBeVisible();
    await expect(luca.getByText("Ce l'ha")).toHaveCount(0);
  });

  test('the search names the friends who have a catalog work', async ({ request }) => {
    const { accessToken } = await signInClient(bruno);
    const response = await request.get(`/api/v1/books/search?q=${encodeURIComponent(`fungo ${word}`)}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    expect(response.status()).toBe(200);
    const body = await response.json();
    expect(body.catalog.map((work: { id: string }) => work.id)).toEqual([workId]);
    expect(body.bosco).toEqual({ [workId]: [adaName, lucaName] });
  });
});
