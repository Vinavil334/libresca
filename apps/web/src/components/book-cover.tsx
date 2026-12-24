'use client';

import { type CoverTone, coverEmblem, coverTone } from '@libresca/domain';
import { type CSSProperties, useState } from 'react';

/** `fill` takes the width of its container, as in a grid of covers. */
type Size = 'small' | 'medium' | 'large' | 'fill';

// The app sizes of SCHERMATE_TANA.md: 48 in the list, 136 on the book card; the grid fills its column.
const widths: Record<Size, string> = {
  small: 'w-[3rem]',
  medium: 'w-[5.5rem]',
  large: 'w-[8.5rem]',
  fill: 'w-full',
};

/** A generated cover carries its label from 80px up: smaller ones stand next to their title. */
const showsLabel: Record<Size, boolean> = { small: false, medium: true, large: true, fill: true };

/** The cloth of the binding. */
const tones: Record<CoverTone, string> = {
  canopy: 'bg-canopy',
  honey: 'bg-honey',
  inverse: 'bg-wood',
  accent: 'bg-accent',
};

/**
 * A 2:3 cover (DESIGN_SYSTEM.md, "Copertine"). Real covers load straight from their source,
 * whole and unfiltered; without one, or when the image does not load, a book bound in
 * cloth: a tone and a small object stable for the title, and a paper label with title and
 * author from 80px up. The text scales with the cover, which is a size container.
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
  const frame = `${widths[size]} aspect-[2/3] shrink-0 overflow-hidden border-(length:--border-ink) border-border`;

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

  const label = showsLabel[size];
  return (
    <div
      role={alt ? 'img' : undefined}
      aria-label={alt || undefined}
      aria-hidden={alt ? undefined : true}
      // The binding is the same by day and by night, like a real one.
      className={`${frame} on-paper ${tones[coverTone(title)]} @container relative`}
    >
      <div className="absolute inset-y-[0] left-[0] w-[9%] border-r-2 border-shadow/40 bg-shadow/20" />
      <div className="absolute inset-y-[0] right-[0] left-[9%] flex flex-col items-center justify-between p-[7%]">
        {label && (
          <div className="flex w-full flex-col gap-[3cqw] bg-surface p-[6%] text-center">
            <span className="line-clamp-4 type-cover wrap-break-word hyphens-auto">{title}</span>
            {author && <span className="line-clamp-2 type-cover-author text-text-muted">{author}</span>}
          </div>
        )}
        <span
          style={{ '--sprite': coverEmblem(title) } as CSSProperties}
          className={`emblem ${label ? 'my-auto w-[34cqw]' : 'my-auto w-[1.5rem]'}`}
        />
      </div>
    </div>
  );
}
