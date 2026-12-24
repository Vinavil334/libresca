import type { SVGProps } from 'react';

/**
 * The small icons, drawn a pixel at a time on a 12px grid and coloured with `currentColor`.
 * A letter is a pixel, a dot is empty. Decorative by default: pass `aria-label` and
 * `aria-hidden={false}` when an icon stands alone. Sizes that are multiples of 12 stay sharp.
 */
function pixelIcon(drawing: string) {
  const rows = drawing.trim().split(/\s+/);
  let path = '';
  rows.forEach((row, y) => {
    for (const run of row.matchAll(/#+/g)) path += `M${run.index} ${y}h${run[0].length}v1h-${run[0].length}z`;
  });
  return function PixelIcon(props: SVGProps<SVGSVGElement>) {
    return (
      <svg
        width="24"
        height="24"
        viewBox="0 0 12 12"
        fill="currentColor"
        shapeRendering="crispEdges"
        aria-hidden
        focusable="false"
        {...props}
      >
        <path d={path} />
      </svg>
    );
  };
}

export const SearchIcon = pixelIcon(`
  ...####.....
  ..#....#....
  .#......#...
  .#......#...
  .#......#...
  .#......#...
  ..#....##...
  ...######...
  .......###..
  ........###.
  .........##.
  ............`);

export const BackIcon = pixelIcon(`
  ............
  .....##.....
  ....##......
  ...##.......
  ..#########.
  .##########.
  ..#########.
  ...##.......
  ....##......
  .....##.....
  ............
  ............`);

export const CloseIcon = pixelIcon(`
  ............
  .##......##.
  .###....###.
  ..###..###..
  ...######...
  ....####....
  ....####....
  ...######...
  ..###..###..
  .###....###.
  .##......##.
  ............`);

export const ChevronDownIcon = pixelIcon(`
  ............
  ............
  ............
  ............
  .##......##.
  .###....###.
  ..###..###..
  ...######...
  ....####....
  .....##.....
  ............
  ............`);

export const PlusIcon = pixelIcon(`
  ............
  .....##.....
  .....##.....
  .....##.....
  .....##.....
  .##########.
  .##########.
  .....##.....
  .....##.....
  .....##.....
  .....##.....
  ............`);

export const ScanIcon = pixelIcon(`
  ###......###
  #..........#
  #.#.##.#.#.#
  ..#.##.#.#..
  ..#.##.#.#..
  ..#.##.#.#..
  ..#.##.#.#..
  ..#.##.#.#..
  ..#.##.#.#..
  #.#.##.#.#.#
  #..........#
  ###......###`);

/** Status icons: Dispensa, in lettura, letto, messo da parte. */
export const PantryIcon = pixelIcon(`
  ..########..
  ..#......#..
  ..#......#..
  ..#......#..
  ..#......#..
  ..#......#..
  ..#......#..
  ..#..##..#..
  ..#.#..#.#..
  ..##....##..
  ..#......#..
  ............`);

export const ReadingIcon = pixelIcon(`
  ............
  .####..####.
  #....##....#
  #.##.##.##.#
  #....##....#
  #.##.##.##.#
  #....##....#
  #.##.##.##.#
  #....##....#
  #####..#####
  .....##.....
  ............`);

export const ReadIcon = pixelIcon(`
  ............
  ..........##
  .........###
  ........###.
  ##.....###..
  ###...###...
  .###.###....
  ..#####.....
  ...###......
  ....#.......
  ............
  ............`);

export const PausedIcon = pixelIcon(`
  ............
  ..###..###..
  ..###..###..
  ..###..###..
  ..###..###..
  ..###..###..
  ..###..###..
  ..###..###..
  ..###..###..
  ..###..###..
  ............
  ............`);
