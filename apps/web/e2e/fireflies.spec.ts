import { expect, test } from '@playwright/test';

import { type TestAccount, createAccount, deleteAccount, deleteWork, signIn, signInClient } from './support/accounts';

/** A made-up word, so titles from parallel runs never match each other. */
const token = () => `luccio${Math.random().toString(36).slice(2, 8)}`;

test.describe('lucciole and the Bosco feed', () => {
  let ada: TestAccount;
  let bruno: TestAccount;
  const workIds: string[] = [];
  const seta = `Seta ${token()}`;
  const stoner = `Stoner ${token()}`;
  const brunoName = `Bruno Lichene ${token()}`;

  test.beforeEach(async () => {
    [ada, bruno] = await Promise.all([createAccount('active'), createAccount('active')]);
    const adaClient = (await signInClient(ada)).client;
    const brunoClient = (await signInClient(bruno)).client;
    expect(
      (await brunoClient.from('profiles').update({ display_name: brunoName }).eq('id', bruno.id)).error,
    ).toBeNull();
    expect((await brunoClient.rpc('request_friendship', { target: ada.id })).error).toBeNull();
    expect((await adaClient.rpc('answer_friendship', { requester: bruno.id, accept: true })).error).toBeNull();
    workIds.length = 0;
    const editions: string[] = [];
    for (const title of [seta, stoner]) {
      const { data, error } = await adaClient.rpc('create_edition', {
        entry: { work: { title, authors: [{ name: 'Ada Muskio' }] }, edition: { publisher: 'Sottobosco' } },
      });
      expect(error).toBeNull();
      const ids = data as { work_id: string; edition_id: string };
      workIds.push(ids.work_id);
      editions.push(ids.edition_id);
    }
    const { data: copy, error } = await adaClient
      .from('copies')
      .insert({ edition_id: editions[0]! })
      .select('id')
      .single();
    expect(error).toBeNull();
    // Bruno starts Stoner and asks Ada for Seta.
    expect(
      (await brunoClient.from('readings').insert({ work_id: workIds[1]!, status: 'reading', started_on: '2026-12-01' }))
        .error,
    ).toBeNull();
    expect((await brunoClient.rpc('request_loan', { copy: copy!.id })).error).toBeNull();
  });
  test.afterEach(async () => {
    await Promise.all([ada, bruno].map(deleteAccount));
    await Promise.all(workIds.map(deleteWork));
  });

  test('a request lights a lucciola, the feed tells what friends read', async ({ browser, baseURL }) => {
    const context = await browser.newContext();
    await signIn(context, ada, baseURL!);
    const page = await context.newPage();
    await page.goto('/friends');

    const feed = page.getByRole('region', { name: 'Cosa succede nel Bosco' });
    await expect(feed.getByText(`${brunoName} ha cominciato «${stoner}»`)).toBeVisible();

    await page
      .getByRole('navigation', { name: 'Nel Bosco' })
      .getByRole('link', { name: /1 lucciola nuova/ })
      .click();
    await expect(page.getByRole('heading', { name: 'Lucciole', level: 1 })).toBeVisible();
    const fresh = page.getByRole('region', { name: 'Nuove' });
    await expect(fresh.getByText(`${brunoName} ti chiede «${seta}».`)).toBeVisible();
    await expect(fresh.getByRole('link', { name: 'Rispondi' })).toHaveAttribute('href', '/loans');

    await fresh.getByRole('button', { name: 'Segna come viste' }).click();
    await expect(
      page.getByRole('region', { name: 'Prima' }).getByText(`${brunoName} ti chiede «${seta}».`),
    ).toBeVisible();
    await expect(page.getByText('le tue notifiche · nessuna nuova')).toBeVisible();

    await context.close();
  });
});
