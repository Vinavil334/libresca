import { countNewNotifications } from '@libresca/data';
import type { ReactNode } from 'react';

import { createSupabaseServerClient } from '@/lib/supabase/server';

import { NavBar } from './nav-bar';

/**
 * A page of the app with the navigation: room at the bottom on a phone for the bar. The
 * Bosco tab lights a lucciola when there are new notifications (F2.8).
 */
export async function AppShell({ children }: { children: ReactNode }) {
  const newFireflies = await countNewNotifications(await createSupabaseServerClient());
  return (
    <div className="flex min-h-dvh flex-col pb-[6rem] lg:pb-[0]">
      <NavBar newFireflies={newFireflies} />
      {children}
    </div>
  );
}
