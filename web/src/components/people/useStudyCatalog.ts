'use client';

import { useEffect, useState } from 'react';
import type { StudyItem } from '@kalantar-bahai/activity-ui';
import { apiFetch, readJsonLenient } from '@/lib/apiClient';
import type { StudyCatalog } from '@/lib/people';

// SRP's grades, texts and books per kind, for the short codes of Books and Courses chips (#688). The same everywhere,
// so each kind is asked once per page load; a kind that can't be read just leaves its chips named in full.
const asked = new Map<string, Promise<StudyItem[]>>();
function load(type: string): Promise<StudyItem[]> {
  let p = asked.get(type);
  if (!p) {
    p = apiFetch(`/api/study-items?type=${encodeURIComponent(type)}`)
      .then(r => readJsonLenient(r, ''))
      .then(d => (d as { studyItems?: StudyItem[] }).studyItems ?? [])
      .catch(() => { asked.delete(type); return []; });
    asked.set(type, p);
  }
  return p;
}

export function useStudyCatalog(types: string[]): StudyCatalog {
  const [catalog, setCatalog] = useState<StudyCatalog>({});
  const want = [...new Set(types)].sort().join(',');
  useEffect(() => {
    if (!want) return;
    let live = true;
    void Promise.all(want.split(',').map(async t => [t, await load(t)] as const))
      .then(pairs => { if (live) setCatalog(Object.fromEntries(pairs)); });
    return () => { live = false; };
  }, [want]);
  return catalog;
}
