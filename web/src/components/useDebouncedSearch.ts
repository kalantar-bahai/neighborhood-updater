import { useEffect, useEffectEvent, useRef } from 'react';
import { readJsonStrict } from '@/lib/apiClient';

// Searches the cluster's people 250ms after the input settles; only the latest search reports. An emptied input
// starts no search and leaves one already sent to report. What the box shows, and clears while typing, is the
// caller's.
export function useDebouncedSearch<T>(input: string, nucleus: string, on: {
  start?: () => void; // the wait is over and the request is going out
  found: (people: T[], more: boolean) => void;
  failed: (message: string) => void;
  settled?: (query: string) => void; // after found or failed
}) {
  const seq = useRef(0);

  const search = useEffectEvent(async (query: string, mine: number) => {
    on.start?.();
    try {
      const res = await fetch(`/api/individuals?nucleus=${encodeURIComponent(nucleus)}&search=${encodeURIComponent(query)}`);
      const data = await readJsonStrict(res, 'Search failed');
      if (mine === seq.current) on.found(data.individuals, Boolean(data.more));
    } catch (e: unknown) {
      if (mine === seq.current) on.failed(e instanceof Error ? e.message : String(e));
    } finally {
      if (mine === seq.current) on.settled?.(query);
    }
  });

  useEffect(() => {
    const query = input.trim();
    if (!query) return;
    const mine = ++seq.current;
    const timer = setTimeout(() => { void search(query, mine); }, 250);
    return () => clearTimeout(timer);
  }, [input, nucleus]);
}
