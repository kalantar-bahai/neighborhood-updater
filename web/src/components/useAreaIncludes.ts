import { useEffect, useState } from 'react';
import { apiFetch, readJson } from '@/lib/apiClient';
import type { IncludesAnswer } from './detail/IncludesPicker';

// What an Area includes and what this user may add (#550), read once for its page: the Included nuclei card and
// Add person both use it. null area: not an Area, nothing read. set: the picker's answer after a change. retry: read again.
export function useAreaIncludes(area: string | null): { data: IncludesAnswer | null; error: string; set: (d: IncludesAnswer) => void; retry: () => void } {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<{ area: string | null; data: IncludesAnswer | null; error: string }>({ area: null, data: null, error: '' });
  useEffect(() => {
    if (!area) return;
    let live = true;
    apiFetch(`/api/area-includes?nucleus=${encodeURIComponent(area)}`)
      .then(res => readJson(res, "Couldn't load what it includes."))
      .then((d: IncludesAnswer) => { if (live) setState({ area, data: d, error: '' }); })
      .catch((e: unknown) => { if (live) setState({ area, data: null, error: e instanceof Error ? e.message : "Couldn't load what it includes." }); });
    return () => { live = false; };
  }, [area, attempt]);
  const mine = state.area === area;
  return { data: mine ? state.data : null, error: mine ? state.error : '', set: d => setState({ area, data: d, error: '' }),
    retry: () => { setState({ area, data: null, error: '' }); setAttempt(a => a + 1); } };
}
