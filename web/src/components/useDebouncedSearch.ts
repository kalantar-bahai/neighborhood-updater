import { useEffect, useEffectEvent, useState } from 'react';
import { apiFetch, readJsonStrict } from '@/lib/apiClient';
import { ownerQuery, type SpaceOwner } from '@/lib/participation';
import { createSearchSchedule } from '@kalantar-bahai/activity-ui';

// Searches the cluster's people 250ms after the input settles; only the latest search reports. What the box
// shows, and clears while typing, is the caller's.
export function useDebouncedSearch<T>(input: string, owner: string | SpaceOwner, on: {
  start?: () => void; // the wait is over and the request is going out
  found: (people: T[], more: boolean) => void;
  failed: (message: string) => void;
  settled?: (query: string) => void; // after found or failed
}) {
  const at = ownerQuery(typeof owner === 'string' ? { nucleus: owner } : owner);
  const [schedule] = useState(() => createSearchSchedule(250));

  const search = useEffectEvent(async (query: string, isLatest: () => boolean) => {
    on.start?.();
    try {
      const res = await apiFetch(`/api/individuals?${at}&search=${encodeURIComponent(query)}`);
      const data = await readJsonStrict(res, 'Search failed');
      if (isLatest()) on.found(data.individuals, Boolean(data.more));
    } catch (e: unknown) {
      if (isLatest()) on.failed(e instanceof Error ? e.message : String(e));
    } finally {
      if (isLatest()) on.settled?.(query);
    }
  });

  useEffect(
    () => schedule(input, (query, isLatest) => { void search(query, isLatest); }),
    [input, at, schedule],
  );
}
