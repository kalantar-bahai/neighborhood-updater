import { useEffect, useEffectEvent, useState } from 'react';
import { readJsonStrict } from '@/lib/apiClient';
import { createSearchSchedule } from '@/lib/searchSchedule';
import type { PersonMatch } from '@/lib/clusterNotebook';

export interface PeopleResult { forQuery: string; limit: number; people: PersonMatch[]; more: boolean; failed: boolean }

// Home's person matches (#220): 300ms after the box settles, as the address search does; only the latest search
// reports. `forQuery` and `limit` are what the answer is for, so the page never shows an older one.
export function usePeopleSearch(input: string, limit: number): PeopleResult {
  const [schedule] = useState(() => createSearchSchedule(300));
  const [result, setResult] = useState<PeopleResult>({ forQuery: '', limit, people: [], more: false, failed: false });

  const search = useEffectEvent(async (query: string, isLatest: () => boolean) => {
    if (query.length < 2) return;
    try {
      const res = await fetch(`/api/people-search?search=${encodeURIComponent(query)}&limit=${limit}`);
      const data = await readJsonStrict(res, 'Person search failed') as { people: PersonMatch[]; more: boolean };
      if (isLatest()) setResult({ forQuery: query, limit, people: data.people, more: data.more, failed: false });
    } catch {
      if (isLatest()) setResult({ forQuery: query, limit, people: [], more: false, failed: true });
    }
  });

  useEffect(
    () => schedule(input, (query, isLatest) => { void search(query, isLatest); }),
    [input, limit, schedule],
  );
  return result;
}
