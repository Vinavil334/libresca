import {
  type SporeAction,
  type SporeStatus,
  type TanaWork,
  isOneOf,
  sporeStatuses,
  sporeThanksMaxLength,
  validateSpore,
} from '@libresca/domain';

import type { LibrescaClient } from './client';
import type { Database } from './database.types';
import { readTanaWorks } from './tana';

type SporeListRow = Database['public']['Functions']['list_spores']['Returns'][number];

/** A spore with its book, as the Spore page and the book page show it. */
export type Spore = Omit<SporeListRow, 'status' | 'note' | 'thanks_note'> & {
  status: SporeStatus;
  note: string | null;
  thanks_note: string | null;
  work: TanaWork | null;
};

/** Every spore the caller sent or received, with its book. `null` when a query fails. */
export async function listSpores(client: LibrescaClient): Promise<Spore[] | null> {
  const { data, error } = await client.rpc('list_spores');
  if (error || !data) return null;
  const works = await readTanaWorks(
    client,
    data.map((row) => row.work_id),
  );
  if (!works) return null;
  return data.flatMap((row) =>
    isOneOf(sporeStatuses, row.status)
      ? [
          {
            ...row,
            status: row.status,
            note: row.note ?? null,
            thanks_note: row.thanks_note ?? null,
            work: works.get(row.work_id) ?? null,
          },
        ]
      : [],
  );
}

export type SendSporesResult =
  | { ok: true; sent: number }
  | { ok: false; reason: 'too_long' | 'no_recipients' | 'too_many' | 'not_friends' | 'failed' };

/** "Manda a Luca e Sara": one spore per friend, with the same two lines. */
export async function sendSpores(
  client: LibrescaClient,
  workId: string,
  recipients: readonly string[],
  note: string,
): Promise<SendSporesResult> {
  const checked = validateSpore(note, recipients);
  if (!checked.ok) return { ok: false, reason: checked.issue };
  const { data, error } = await client.rpc('send_spores', {
    work: workId,
    recipients: checked.recipients,
    ...(checked.note ? { note: checked.note } : {}),
  });
  if (error) return { ok: false, reason: error.code === 'P0002' ? 'not_friends' : 'failed' };
  return { ok: true, sent: data };
}

export type AnswerSporeResult = 'done' | 'too_long' | 'not_found' | 'failed';

/** The recipient's answers: "Mettilo in Dispensa", "L'ho già letto", "Non fa per me", "Di' grazie". */
export async function answerSpore(
  client: LibrescaClient,
  sporeId: string,
  action: SporeAction,
  thanks?: string,
): Promise<AnswerSporeResult> {
  const clean = thanks?.trim() || null;
  if (clean && clean.length > sporeThanksMaxLength) return 'too_long';
  const { data, error } = await client.rpc('answer_spore', {
    spore: sporeId,
    action,
    ...(clean ? { thanks: clean } : {}),
  });
  if (error) return 'failed';
  return data ? 'done' : 'not_found';
}
