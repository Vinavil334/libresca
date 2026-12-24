import { describe, expect, it } from 'vitest';

import { coverEmblem, coverEmblemCount, creatureForName, friendCreatures } from './creatures';

describe('creatureForName', () => {
  it('always gives the same mushroom to the same name', () => {
    expect(creatureForName('Marta Rossi')).toBe(creatureForName('  marta rossi '));
    expect(friendCreatures).toContain(creatureForName('Àgata Funghétti'));
  });

  it('works without a name', () => {
    expect(friendCreatures).toContain(creatureForName(''));
  });

  it('spreads names over many mushrooms', () => {
    const names = ['Marta', 'Luca', 'Sara', 'Pietro', 'Anna', 'Elena', 'Marco', 'Giada', 'Nino', 'Irene'];
    expect(new Set(names.map(creatureForName)).size).toBeGreaterThanOrEqual(5);
  });
});

describe('coverEmblem', () => {
  it('is stable and inside the sheet', () => {
    for (const title of ['Il barone rampante', 'Dune', '', '東京']) {
      expect(coverEmblem(title)).toBe(coverEmblem(title));
      expect(coverEmblem(title)).toBeGreaterThanOrEqual(0);
      expect(coverEmblem(title)).toBeLessThan(coverEmblemCount);
    }
  });
});
