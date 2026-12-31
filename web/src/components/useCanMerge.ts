import { useEffect, useState } from 'react';
import { apiFetch } from '@/lib/apiClient';

// Whether the user may merge people (Administrators: canMergePeople), for "Merge with…" (Q191). /api/admin/merge?can=1
// answers 200 { canMerge } either way (#679: a CSO's no is not a 403); only such a real answer is kept for the page. A
// failed request is asked again next time (coordinator).
let known: boolean | null = null;
let asking: Promise<boolean> | null = null;
export function askCanMerge(): Promise<boolean> {
  if (known !== null) return Promise.resolve(known);
  asking ??= apiFetch('/api/admin/merge?can=1').then(
    async r => {
      const body = r.status === 200 ? await r.json().catch(() => null) as { canMerge?: unknown } | null : null;
      if (typeof body?.canMerge !== 'boolean') return false;
      known = body.canMerge;
      return known;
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
