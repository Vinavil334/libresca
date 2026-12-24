import type { CSSProperties, ReactNode } from 'react';

/** The places of the wood, one for each part of the app. */
export type Scene = 'tana' | 'bosco' | 'micelio' | 'loans' | 'lucciole' | 'me' | 'shelves' | 'add' | 'gifts' | 'book';

/** The place as a CSS variable: `pixel.css` holds its day and its night. */
const sceneStyle = (scene: string) => ({ '--scene': `var(--scene-${scene})` }) as CSSProperties;

/**
 * The top of a page (DESIGN_SYSTEM.md, "Scene"): a place of the wood with the title on a
 * wooden sign. It turns to night with the theme.
 */
export function SceneHeader({
  scene,
  title,
  subtitle,
  tall = false,
}: {
  scene: Scene;
  title: string;
  subtitle?: ReactNode;
  /** Half the screen, for a page that is mostly a welcome. */
  tall?: boolean;
}) {
  return (
    <header
      style={sceneStyle(scene)}
      className={`flex items-end px-4 py-5 sm:px-6 lg:pb-8 ${tall ? 'min-h-[45dvh]' : 'min-h-[9.5rem] lg:min-h-[14.25rem]'} ${scene === 'micelio' ? 'scene-soil' : 'scene'}`}
    >
      <div className="flex max-w-[62%] min-w-[0] frame-sign flex-col gap-1 px-1 pb-1 text-on-wood sm:max-w-[60%]">
        <h1 className="type-display-xl wrap-break-word hyphens-auto">{title}</h1>
        {subtitle && <p className="type-small text-on-wood-muted">{subtitle}</p>}
      </div>
    </header>
  );
}

/** A lower strip of the same meadow, for pages whose title is a book: it holds only their links. */
export function SceneStrip({ children }: { children?: ReactNode }) {
  return (
    <div
      style={sceneStyle('book')}
      className="flex min-h-[8rem] items-start justify-between gap-3 scene px-4 pt-3 sm:px-6"
    >
      {children}
    </div>
  );
}

/** A link carved in a small sign, readable over any scene. */
export const signLinkClasses =
  'inline-flex min-h-[2.75rem] items-center gap-2 frame-button-wood px-1 type-label text-on-wood';
