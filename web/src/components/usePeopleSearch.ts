import { useEffect, useEffectEvent, useState } from 'react';
import { apiFetch, readJsonStrict } from '@/lib/apiClient';
import { createSearchSchedule } from '@kalantar-bahai/activity-ui';
import type { PersonMatch } from '@/lib/clusterNotebook';

export interface PeopleResult { forQuery: string; limit: number; archived: boolean; people: PersonMatch[]; more: boolean; failed: boolean }

// Home's person matches (#220): 300ms after the box settles, as the address search does; only the latest search
// reports. `forQuery`, `limit` and `archived` are what the answer is for, so the page never shows an older one.
// archived: an Administrator's or CSO's "Include archived" (owner's Q174).
export function usePeopleSearch(input: string, limit: number, archived = false): PeopleResult {
  const [schedule] = useState(() => createSearchSchedule(300));
  const [result, setResult] = useState<PeopleResult>({ forQuery: '', limit, archived, people: [], more: false, failed: false });

  const search = useEffectEvent(async (query: string, isLatest: () => boolean) => {
    if (query.length < 2) return;
    try {
      const res = await apiFetch(`/api/people-search?search=${encodeURIComponent(query)}&limit=${limit}${archived ? '&archived=1' : ''}`);
      const data = await readJsonStrict(res, 'Person search failed') as { people: PersonMatch[]; more: boolean };
      if (isLatest()) setResult({ forQuery: query, limit, archived, people: data.people, more: data.more, failed: false });
    } catch {
      if (isLatest()) setResult({ forQuery: query, limit, archived, people: [], more: false, failed: true });
    }
  });

  useEffect(
    () => schedule(input, (query, isLatest) => { void search(query, isLatest); }),
    [input, limit, archived, schedule],
  );
  return result;
}
