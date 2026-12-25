'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

import { findCovers } from '@/lib/find-covers';

/** Looks for the cover of a book opened without one, and shows the page again when it is found. */
export function FindCover({ workId }: { workId: string }) {
  const router = useRouter();
  useEffect(() => {
    const leaving = new AbortController();
    void findCovers([workId], leaving.signal).then((covers) => {
      if (covers[workId] && !leaving.signal.aborted) router.refresh();
    });
    return () => leaving.abort();
  }, [workId, router]);
  return null;
}
