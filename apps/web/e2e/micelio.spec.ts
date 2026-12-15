import { expect, test } from '@playwright/test';

import { type TestAccount, createAccount, deleteAccount, deleteWork, signIn, signInClient } from './support/accounts';

const token = () => `micelio${Math.random().toString(36).slice(2, 8)}`;

test.describe('micelio', () => {
  let ada: TestAccount;
  let bruno: TestAccount;
  let carla: TestAccount;
  const workIds: string[] = [];
  const loved = `Seta del sottobosco ${token()}`;
  const meh = `Muschio tiepido ${token()}`;
  const hidden = `Funghi segreti ${token()}`;
  const brunoName = `Bruno Lichene ${token()}`;
  const carlaName = `Carla Spugnola ${token()}`;

  test.beforeEach(async () => {
    [ada, bruno, carla] = await Promise.all([
      createAccount('active'),
      createAccount('active'),
      createAccount('active'),
    ]);
    const adaClient = (await signInClient(ada)).client;
    const brunoClient = (await signInClient(bruno)).client;
    const carlaClient = (await signInClient(carla)).client;
    expect(
      (await brunoClient.from('profiles').update({ display_name: brunoName }).eq('id', bruno.id)).error,
    ).toBeNull();
    // Carla keeps her books out of her friends' recommendations.
    expect(
      (
        await carlaClient
          .from('profiles')
          .update({ display_name: carlaName, helps_friend_recommendations: false })
          .eq('id', carla.id)
      ).error,
    ).toBeNull();
    for (const friend of [bruno, carla]) {
      expect((await adaClient.rpc('request_friendship', { target: friend.id })).error).toBeNull();
    }
    expect((await brunoClient.rpc('answer_friendship', { requester: ada.id, accept: true })).error).toBeNull();
    expect((await carlaClient.rpc('answer_friendship', { requester: ada.id, accept: true })).error).toBeNull();

    const add = async (title: string) => {
      const { data, error } = await brunoClient.rpc('create_edition', {
        entry: { work: { title, authors: [{ name: 'Ada Muskio' }] }, edition: { publisher: 'Sottobosco' } },
      });
      expect(error).toBeNull();
      const ids = data as { work_id: string; edition_id: string };
      workIds.push(ids.work_id);
      return ids;
    };
    const lovedIds = await add(loved);
    const mehIds = await add(meh);
    const hiddenIds = await add(hidden);
    expect(
      (
        await brunoClient.from('readings').insert([
          { work_id: lovedIds.work_id, status: 'read', rating_quarter: 19 },
          { work_id: mehIds.work_id, status: 'read', rating_quarter: 8 },
        ])
      ).error,
    ).toBeNull();
    expect(
      (await brunoClient.from('copies').insert({ edition_id: lovedIds.edition_id, is_lendable: true })).error,
    ).toBeNull();
    expect(
      (await carlaClient.from('readings').insert({ work_id: hiddenIds.work_id, status: 'read', rating_quarter: 20 }))
        .error,
    ).toBeNull();
  });
  test.afterEach(async () => {
    await Promise.all(workIds.splice(0).map(deleteWork));
    await Promise.all([ada, bruno, carla].map(deleteAccount));
  });

  test('recommends what a friend loved, with the reasons, and logs it', async ({ context, page, baseURL }) => {
    await signIn(context, ada, baseURL!);
    await page.goto('/');
    await page.getByRole('link', { name: 'Micelio' }).first().click();
    await expect(page).toHaveURL(/\/micelio$/);

    const card = page.getByRole('listitem').filter({ has: page.getByRole('link', { name: loved }) });
    await expect(card.getByText(`${brunoName} gli ha dato 4,75 funghetti`)).toBeVisible();
    await expect(card.getByText(`Ce l'ha ${brunoName}: si può prestare`)).toBeVisible();
    // Not what Bruno did not like, nor what Carla keeps out of the Micelio.
    await expect(page.getByRole('link', { name: meh })).toHaveCount(0);
    await expect(page.getByRole('link', { name: hidden })).toHaveCount(0);

    await card.getByRole('link', { name: loved }).click();
    await expect(page).toHaveURL(/\/books\/.+\?from=micelio$/);

    const adaClient = (await signInClient(ada)).client;
    await expect
      .poll(async () => {
        const { data } = await adaClient.from('reco_events').select('event, surface, model_version').order('id');
        return data;
      })
      .toEqual([
        { event: 'shown', surface: 'micelio', model_version: 'm0-social-1' },
        { event: 'opened', surface: 'micelio', model_version: null },
      ]);
  });

  test('says it is still growing when there is nothing to recommend', async ({ context, page, baseURL }) => {
    await signIn(context, bruno, baseURL!);
    await page.goto('/micelio');
    await expect(page.getByRole('heading', { name: 'Il Micelio sta ancora crescendo' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Invita qualcuno nel Bosco' })).toBeVisible();
  });
});
