import { creatureForName } from '@libresca/domain';

import { Creature } from './creature';

/** The mushroom that stands for a person, always the same for the same name. */
export function Avatar({ name }: { name: string }) {
  return <Creature name={creatureForName(name)} />;
}
