import { describe, expect, it } from 'vitest';

import { notificationKinds, notificationTarget, splitNotifications } from './notifications';

describe('notificationTarget', () => {
  it('asks for an answer only when there is something to answer', () => {
    const replies = notificationKinds.filter((kind) => notificationTarget({ kind, actor_id: 'a' }).action === 'reply');
    expect(replies).toEqual(['friend_request', 'loan_request']);
  });

  it('leads to the right place', () => {
    expect(notificationTarget({ kind: 'friend_accepted', actor_id: 'marta' }).href).toBe('/friends/marta');
    expect(notificationTarget({ kind: 'loan_reminder', actor_id: 'marta' }).href).toBe('/loans?side=borrowed');
    expect(notificationTarget({ kind: 'spore_thanks', actor_id: 'marta' }).href).toBe('/spores?side=sent');
  });
});

describe('splitNotifications', () => {
  it('puts the new ones first, keeping the order', () => {
    const rows = [
      { kind: 'spore' as const, actor_id: null, seen_at: null, id: 1 },
      { kind: 'spore' as const, actor_id: null, seen_at: '2026-12-01', id: 2 },
      { kind: 'spore' as const, actor_id: null, seen_at: null, id: 3 },
    ];
    const { fresh, earlier } = splitNotifications(rows);
    expect(fresh.map((row) => row.id)).toEqual([1, 3]);
    expect(earlier.map((row) => row.id)).toEqual([2]);
  });
});
