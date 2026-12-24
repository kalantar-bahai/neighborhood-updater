import { useEffect, useEffectEvent, useState } from 'react';
import { apiFetch, readJsonStrict } from '@/lib/apiClient';
import { createSearchSchedule } from '@kalantar-bahai/activity-ui';
import { mergeAddressHits } from '@/lib/addressSearch';
import type { AddressHit } from '@/lib/clusterNotebook';

// Home's address matches (#203): 300ms after the box settles, one search per cluster the user's nuclei are in; only
// the latest search reports. `forQuery` is the text the hits answer, so the page never shows an older answer.
export function useAddressSearch(input: string, clusters: string[]): { forQuery: string; hits: AddressHit[]; failed: boolean } {
  const [schedule] = useState(() => createSearchSchedule(300));
  const [result, setResult] = useState<{ forQuery: string; hits: AddressHit[]; failed: boolean }>({ forQuery: '', hits: [], failed: false });
  const clusterKey = clusters.join('\n');

  const search = useEffectEvent(async (query: string, isLatest: () => boolean) => {
    if (query.length < 2) return;
    try {
      const answers = await Promise.all(clusters.map(async c => {
        const res = await apiFetch(`/api/addresses?cluster=${encodeURIComponent(c)}&search=${encodeURIComponent(query)}`);
        return (await readJsonStrict(res, 'Address search failed')).hits as AddressHit[];
      }));
      if (isLatest()) setResult({ forQuery: query, hits: mergeAddressHits(answers, 20), failed: false });
    } catch {
      if (isLatest()) setResult({ forQuery: query, hits: [], failed: true });
    }
  });

  useEffect(
    () => schedule(input, (query, isLatest) => { void search(query, isLatest); }),
    [input, clusterKey, schedule],
  );
  return result;
}
