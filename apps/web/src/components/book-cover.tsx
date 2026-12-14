'use client';

import { type CoverTone, coverTone } from '@libresca/domain';
import { useState } from 'react';

/** `fill` takes the width of its container, as in a grid of covers. */
type Size = 'small' | 'medium' | 'large' | 'fill';

// The app sizes of SCHERMATE_TANA.md: 48 in the list, 136 on the book card; the grid fills its column.
const widths: Record<Size, string> = {
  small: 'w-[3rem]',
  medium: 'w-[5.5rem]',
  large: 'w-[8.5rem]',
  fill: 'w-full',
};

/** The author is written on a generated cover only from 80px up (DESIGN_SYSTEM.md). */
const showsAuthor: Record<Size, boolean> = { small: false, medium: true, large: true, fill: true };

const tones: Record<CoverTone, { frame: string; cap: string }> = {
  canopy: { frame: 'bg-canopy text-on-canopy', cap: 'fill-cap' },
  honey: { frame: 'bg-honey text-on-honey', cap: 'fill-cap' },
  inverse: { frame: 'bg-inverse text-on-inverse', cap: 'fill-cap' },
  // On the red ground a red cap would vanish: it turns honey.
  accent: { frame: 'bg-accent text-on-accent', cap: 'fill-honey' },
};

/**
 * A 2:3 cover with the ink outline (DESIGN_SYSTEM.md, "Copertine"). Real covers load
 * straight from their source, whole and unfiltered; without one, or when the image does
 * not load, the generated cover of F1.10: a tone stable for the title, a mushroom cap
 * in the middle, shaded ground below, the title in Fraunces at the bottom and the author
 * from 80px up. The text scales with the cover, which is a size container.
 *
 * `alt`: the description when the cover stands for the book; leave it empty when the
 * title is written next to it, so screen readers do not hear it twice.
 */
export function BookCover({
  title,
  author,
  url,
  size = 'medium',
  alt = '',
}: {
  title: string;
  author?: string | null;
  url?: string | null;
  size?: Size;
  alt?: string;
}) {
  const [failed, setFailed] = useState<string | null>(null);
  const frame = `${widths[size]} aspect-[2/3] shrink-0 overflow-hidden rounded-cover border-(length:--border-ink) border-border`;

  if (url && failed !== url) {
    return (
      // Covers come straight from Open Library or Google Books: no Vercel image optimisation (CLAUDE.md).
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={url}
        alt={alt}
        loading="lazy"
        decoding="async"
        onError={() => setFailed(url)}
        className={`${frame} bg-surface-raised object-cover`}
      />
    );
  }

  const tone = tones[coverTone(title)];
  return (
    <div
      role={alt ? 'img' : undefined}
      aria-label={alt || undefined}
      aria-hidden={alt ? undefined : true}
      className={`${frame} ${tone.frame} relative @container`}
    >
      <svg
        viewBox="0 0 100 150"
        preserveAspectRatio="none"
        className="absolute inset-[0] size-full"
        aria-hidden
        focusable="false"
      >
        <rect x="0" y="108" width="100" height="42" className="fill-shadow opacity-25" />
        <path d="M24 72 A26 26 0 0 1 76 72 Z" className={tone.cap} />
      </svg>
      <div className="absolute inset-[0] flex flex-col justify-end gap-[2px] p-[8%]">
        <span className="relative type-cover line-clamp-4 wrap-break-word hyphens-auto">{title}</span>
        {author && showsAuthor[size] && (
          <span className="relative type-cover-author line-clamp-2 uppercase opacity-85">{author}</span>
        )}
      </div>
    </div>
  );
}
