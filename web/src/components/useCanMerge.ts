import { useEffect, useState } from 'react';

// Whether the user may merge people (Administrators: canMergePeople), for "Merge with…" (Q191). Asked once per page
// load: /api/admin/merge answers 403 for anyone else.
let asked: Promise<boolean> | null = null;
function ask(): Promise<boolean> {
  asked ??= fetch('/api/admin/merge').then(r => r.ok, () => false);
  return asked;
}

export function useCanMerge(): boolean {
  const [can, setCan] = useState(false);
  useEffect(() => {
    let live = true;
    void ask().then(ok => { if (live) setCan(ok); });
    return () => { live = false; };
  }, []);
  return can;
}
