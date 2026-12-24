import { type Creature as Name, creatures } from '@libresca/domain';
import type { CSSProperties } from 'react';

/**
 * A creature of the wood, from the sprite sheet of `tools/pixel_art/build.py`. Decorative
 * only. Its width must be a multiple of 24px, so the pixels stay square; `alive` makes it
 * breathe, unless the person asked for less motion.
 */
export function Creature({
  name,
  alive = false,
  className = 'w-[3rem]',
}: {
  name: Name;
  alive?: boolean;
  className?: string;
}) {
  const style = { '--sprite': creatures.indexOf(name), '--sprites': creatures.length } as CSSProperties;
  return (
    <span aria-hidden style={style} className={`creature shrink-0 ${alive ? 'creature-alive' : ''} ${className}`} />
  );
}
