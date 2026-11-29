import { useCallback, useEffect, useRef, useState } from 'react';
import { adminRead } from '@/lib/apiClient';

// One of a cluster's admin lists (the answer's `field`), read on mount, when `version` changes, and by reload().
// Only the latest read writes, so an older answer never replaces a newer one. A failed read keeps the list shown.
export function useClusterList<T>(url: string, field: string, failed: string, version?: number) {
  const [list, setList] = useState<T[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const readSeq = useRef(0);

  // A promise chain, not async/await: react-hooks/set-state-in-effect then sees that no state is set at once.
  const reload = useCallback(() => {
    const seq = ++readSeq.current;
    return adminRead(url, failed).then(({ data, error }) => {
      if (seq !== readSeq.current) return;
      if (error) { setLoadError(error); return; }
      setLoadError(''); setList(data[field]);
    });
  }, [url, field, failed]);

  useEffect(() => { void reload(); }, [reload, version]);

  return { list, loadError, reload };
}
