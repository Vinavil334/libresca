import { expect, test } from '@playwright/test';

import { type TestAccount, createAccount, deleteAccount, deleteWork, signIn, signInClient } from './support/accounts';

const token = () => `spora${Math.random().toString(36).slice(2, 8)}`;

/** A valid, made-up ISBN-13, so parallel runs never collide. */
function randomIsbn(): string {
  const digits = `979${String(Math.floor(Math.random() * 1e9)).padStart(9, '0')}`;
  const sum = [...digits].reduce((total, digit, index) => total + Number(digit) * (index % 2 === 0 ? 1 : 3), 0);
  return `${digits}${(10 - (sum % 10)) % 10}`;
}

test.describe('export', () => {
  let ada: TestAccount;
  let bruno: TestAccount;
  let title: string;
  let workId: string;

  test.beforeEach(async () => {
    ada = await createAccount('active');
    bruno = await createAccount('active');
    title = `Il bosco da portare via ${token()}`;
    const { client } = await signInClient(ada);
    const { data, error } = await client.rpc('create_edition', {
      entry: {
        work: { title, authors: [{ name: 'Ada Muskio' }] },
        edition: { isbn13: randomIsbn(), publisher: 'Sottobosco' },
      },
    });
    expect(error).toBeNull();
    const ids = data as { work_id: string; edition_id: string };
    workId = ids.work_id;
    const copy = await client
      .from('copies')
      .insert({ edition_id: ids.edition_id, visibility: 'private', notes: 'Dedica, à la nonna' });
    expect(copy.error).toBeNull();
    const reading = await client
      .from('readings')
      .insert({ work_id: workId, status: 'read', finished_on: '2024-03-18', rating_quarter: 18 });
    expect(reading.error).toBeNull();
  });
  test.afterEach(async () => {
    await deleteWork(workId);
    await deleteAccount(ada);
    await deleteAccount(bruno);
  });

  test('downloads the Tana as CSV from the "Tu" page', async ({ page, context, baseURL }) => {
    await signIn(context, ada, baseURL!);
    await page.goto('/me');
    const section = page.getByRole('region', { name: 'I tuoi dati' });
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      section.getByRole('link', { name: 'Scarica il CSV' }).click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/^libresca-\d{4}-\d{2}-\d{2}\.csv$/);
    const path = await download.path();
    const { readFile } = await import('node:fs/promises');
    const csv = await readFile(path, 'utf8');
    expect(csv).toContain('Book Id,Title,Author');
    expect(csv).toContain(title);
    expect(csv).toContain('"Dedica, à la nonna"');
    expect(csv).toContain('2024/03/18');
  });

  test('the API returns everything of the caller, private data included, and nothing of others', async ({
    request,
    baseURL,
  }) => {
    expect((await request.get(`${baseURL}/api/v1/export?format=json`)).status()).toBe(401);

    const { accessToken } = await signInClient(ada);
    const auth = { Authorization: `Bearer ${accessToken}` };
    expect((await request.get(`${baseURL}/api/v1/export?format=xlsx`, { headers: auth })).status()).toBe(400);

    const response = await request.get(`${baseURL}/api/v1/export?format=json`, { headers: auth });
    expect(response.ok()).toBe(true);
    expect(response.headers()['content-disposition']).toMatch(/attachment; filename="libresca-.*\.json"/);
    const doc = await response.json();
    expect(doc).toMatchObject({ format: 'libresca-export', version: 1 });
    expect(doc.books).toHaveLength(1);
    expect(doc.books[0]).toMatchObject({
      work: { title, authors: [{ name: 'Ada Muskio' }] },
      copies: [{ visibility: 'private', notes: 'Dedica, à la nonna' }],
      readings: [{ status: 'read', finished_on: '2024-03-18', rating: 4.5 }],
    });

    const other = await signInClient(bruno);
    const empty = await request.get(`${baseURL}/api/v1/export?format=json`, {
      headers: { Authorization: `Bearer ${other.accessToken}` },
    });
    expect((await empty.json()).books).toEqual([]);
  });
});
