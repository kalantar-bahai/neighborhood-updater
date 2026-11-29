import type { ActivityCounts } from './clusterNotebook';
import type { Activity } from '@/types';

// Helpers for the activities card's group view, which shows cluster-notebook's activityTotals (owner, 2026-11-27).

const FIELDS = ['number', 'participants', 'participantsFof'] as const;

// Field-wise sum for the group view's total rows. Null means not recorded, so a field stays null unless at least
// one input has a value for it.
export function sumCounts(list: ActivityCounts[]): ActivityCounts {
  const out: ActivityCounts = { number: null, participants: null, participantsFof: null };
  for (const counts of list) {
    for (const f of FIELDS) {
      const v = counts[f];
      if (v !== null) out[f] = (out[f] ?? 0) + v;
    }
  }
  return out;
}

// The switch's group option, or null (no switch) when no nucleus is under this one. nucleiCounted includes this one.
export function groupLabel(nucleiCounted: number | undefined): string | null {
  const under = (nucleiCounted ?? 1) - 1;
  return under >= 1 ? `With ${under} under it` : null;
}

export function countText(n: number | null): string {
  return n === null ? '' : String(n);
}

// The activities card's total rows, from the cells as typed. A cell that isn't a whole number (part-way through
// a correction, say) counts as nothing rather than turning the total into "NaN".
export function actTotal(acts: (Activity | undefined)[]) {
  const n = (v: string | undefined) => (v && /^\d+$/.test(v.trim()) ? parseInt(v, 10) : 0);
  return acts.reduce((acc, a) => ({
    act:  acc.act  + n(a?.act),
    part: acc.part + n(a?.part),
    fof:  acc.fof  + n(a?.fof),
  }), { act: 0, part: 0, fof: 0 });
}
