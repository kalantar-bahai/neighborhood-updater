import { useEffect, useState } from 'react';
import { apiFetch } from '@/lib/apiClient';

// Whether the user may merge people (Administrators: canMergePeople), for "Merge with…" (Q191). /api/admin/merge answers
// 200 or 403; only such a real answer is kept for the page. A failed request is asked again next time (coordinator).
let known: boolean | null = null;
let asking: Promise<boolean> | null = null;
export function askCanMerge(): Promise<boolean> {
  if (known !== null) return Promise.resolve(known);
  asking ??= apiFetch('/api/admin/merge').then(
    r => {
      if (r.status === 200 || r.status === 403) known = r.status === 200;
      return r.status === 200;
    },
    () => false,
  ).finally(() => { asking = null; });
  return asking;
}

export function useCanMerge(): boolean {
  const [can, setCan] = useState(known ?? false);
  useEffect(() => {
    let live = true;
    void askCanMerge().then(ok => { if (live) setCan(ok); });
    return () => { live = false; };
  }, []);
  return can;
}
