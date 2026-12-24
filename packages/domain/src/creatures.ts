/**
 * The creatures of the wood, in the order of the sprite sheet drawn by
 * `tools/pixel_art/build.py`. The mushrooms come first: one of them stands for each friend.
 */
export const friendCreatures = [
  'funghetto',
  'porcino',
  'chiodino',
  'gallinaccio',
  'morchella',
  'mazza',
  'vescia',
  'russola',
  'prataiolo',
  'ovolo',
  'coprino',
  'gelone',
  'esca',
  'lattario',
] as const;

export const creatures = [
  ...friendCreatures,
  'reader',
  'snail',
  'firefly',
  'woodworm',
  'mole',
  'squirrel',
  'tit',
  'frog',
] as const;
export type Creature = (typeof creatures)[number];

/** How many objects can be printed on a generated cover, as in the sheet of the emblems. */
export const coverEmblemCount = 10;

function hash(text: string, factor: number): number {
  let value = 7;
  for (const char of text.normalize('NFC').toLowerCase()) {
    value = (value * factor + (char.codePointAt(0) ?? 0)) >>> 0;
  }
  return value;
}

/**
 * The mushroom that stands for a person until they can choose one. Stable: the same name
 * always gets the same mushroom, on every device.
 */
export function creatureForName(name: string): Creature {
  return friendCreatures[hash(name.trim(), 33) % friendCreatures.length] ?? 'funghetto';
}

/** The object printed on the generated cover of a title, from 0. Stable like `coverTone`. */
export function coverEmblem(title: string): number {
  return hash(title, 37) % coverEmblemCount;
}
