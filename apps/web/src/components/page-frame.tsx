import type { ReactNode } from 'react';

/** The page itself: the whole screen on a phone, a board in the middle of the wood on a wide one. */
export function PageFrame({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-1 flex-col bg-surface lg:mx-auto lg:my-6 lg:w-full lg:max-w-5xl lg:frame-panel">
      {children}
    </div>
  );
}

/** A page without the navigation: signing in, an invite, a form with a way back. */
export function BarePage({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col lg:hedge">
      <PageFrame>{children}</PageFrame>
    </div>
  );
}
