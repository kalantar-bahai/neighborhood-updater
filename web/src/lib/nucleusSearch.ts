import type { NucleusSummary } from '@/types';

// The home page's search (owner, 2026-11-28): nuclei whose name contains the text, in any case, by name.
// A blank query matches nothing; the page shows its usual grouped list instead.
export function searchNuclei(rows: NucleusSummary[], query: string): NucleusSummary[] {
  return searchByName(rows, query, r => r.nucleus);
}

// The same rule for any list of named things, so every nucleus search matches alike (Admin linking, #272).
export function searchByName<T>(items: T[], query: string, name: (item: T) => string): T[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  return items.filter(i => name(i).toLowerCase().includes(q)).sort((a, b) => name(a).localeCompare(name(b)));
}
