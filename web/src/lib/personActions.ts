import type { AdminPerson, PersonDetails } from './clusterNotebook';

// Q191 (owner: "yes", 2026-12-12): the actions on a person, the same in the shared PersonView on every screen. Words in
// the "⋯" menu, as few as the pictures. Move, Hide, Archive and Delete join once cluster-notebook says who may.
export type PersonMenuItem = { key: 'open' | 'merge'; label: string };

// here: the nucleus whose page this is (the People card), which needs no Open.
export function personMenu(p: { nucleus: string | null; canOpenNucleus: boolean; canMerge: boolean; here?: string | null }): PersonMenuItem[] {
  const items: PersonMenuItem[] = [];
  if (p.nucleus && p.canOpenNucleus && p.nucleus !== p.here) items.push({ key: 'open', label: `Open ${p.nucleus}` });
  if (p.canMerge) items.push({ key: 'merge', label: 'Merge with…' });
  return items;
}

/** Merge with…: the merge page, this person filled in as the one to keep (coordinator, 2026-12-12). */
export const mergeWithUrl = (individualId: string) => `/admin/merge?keep=${encodeURIComponent(individualId)}`;

/** The person kept, as the merge page holds a picked person, from their details; null without a cluster to merge in. */
export function mergeKeepPerson(d: PersonDetails): { cluster: string; person: AdminPerson } | null {
  const place = d.individual.place;
  if (!place?.cluster) return null;
  return {
    cluster: place.cluster,
    person: {
      individual: d.individual, ageCategory: d.individual.ageCategory ?? null,
      placePath: [place.cluster, place.locality, place.name].filter((x): x is string => Boolean(x)),
      hasAccess: false, pendingInvitation: null, address: d.address ?? null,
    } as AdminPerson,
  };
}
