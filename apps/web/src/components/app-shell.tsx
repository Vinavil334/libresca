import { countNewNotifications } from '@libresca/data';
import type { ReactNode } from 'react';

import { createSupabaseServerClient } from '@/lib/supabase/server';

import { NavBar } from './nav-bar';
import { PageFrame } from './page-frame';

/**
 * A page of the app with the navigation: room at the bottom on a phone for the bar;
 * on a wide screen the page is a board in the middle of the wood. The
 * Bosco tab lights a lucciola when there are new notifications (F2.8).
 */
export async function AppShell({ children }: { children: ReactNode }) {
  const newFireflies = await countNewNotifications(await createSupabaseServerClient());
  return (
    <div className="flex min-h-dvh flex-col pb-[5.5rem] lg:hedge lg:pb-[0]">
      <NavBar newFireflies={newFireflies} />
      <PageFrame>{children}</PageFrame>
    </div>
  );
}
