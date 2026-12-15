import type { RecoEventInput } from '@libresca/domain';

import type { LibrescaClient } from './client';

/**
 * Logs what the caller was shown or opened, for the Micelio (F2.9). Never in the way:
 * a failure is only reported, and the page goes on. Returns whether it was logged.
 */
export async function logRecoEvents(client: LibrescaClient, events: readonly RecoEventInput[]): Promise<boolean> {
  if (events.length === 0) return true;
  const { error } = await client.from('reco_events').insert(
    events.slice(0, 200).map(({ workId, event, surface, modelVersion }) => ({
      work_id: workId,
      event,
      surface,
      model_version: modelVersion ?? null,
    })),
  );
  return !error;
}
