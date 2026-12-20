import type { AdminPerson, PersonDetails } from './clusterNotebook';
import { hideNote } from './people';

// Q191 (owner: "yes", 2026-12-12): the actions on a person, the same in the shared PersonView on every screen. Words in
// the "⋯" menu, as few as the pictures. Move, Hide, Archive and Delete join once cluster-notebook says who may.
export type PersonMenuKey = 'open' | 'move' | 'hide' | 'unhide' | 'merge' | 'archive' | 'unarchive' | 'delete';
export type PersonMenuItem = { key: PersonMenuKey; label: string; nucleus?: string };

// here: the nucleus whose page this is (the People card), which needs no Open. hideAt / unhideAt: the nuclei where the
// user may hide them, or end their hide (cluster-notebook #431). archive: what Archive would do, if the user may.
export function personMenu(p: {
  nucleus: string | null; canOpenNucleus: boolean; canMerge: boolean; here?: string | null;
  hideAt?: string[]; unhideAt?: string[]; archive?: 'archive' | 'unarchive' | null; canDelete?: boolean;
  // canMove (cluster-notebook #431): the server would move them somewhere. Without a nucleus, "Add to a nucleus…" is a
  // button of its own (Q191), not a menu item.
  canMove?: boolean;
}): PersonMenuItem[] {
  const items: PersonMenuItem[] = [];
  if (p.nucleus && p.canOpenNucleus && p.nucleus !== p.here) items.push({ key: 'open', label: `Open ${p.nucleus}` });
  if (p.nucleus && p.canMove) items.push({ key: 'move', label: 'Move to another nucleus…' });
  for (const n of p.hideAt ?? []) items.push({ key: 'hide', label: `Hide from ${n}…`, nucleus: n });
  for (const n of p.unhideAt ?? []) items.push({ key: 'unhide', label: `Unhide from ${n}`, nucleus: n });
  if (p.canMerge) items.push({ key: 'merge', label: 'Merge with…' });
  if (p.archive === 'archive') items.push({ key: 'archive', label: 'Archive…' });
  if (p.archive === 'unarchive') items.push({ key: 'unarchive', label: 'Unarchive…' });
  if (p.canDelete) items.push({ key: 'delete', label: 'Delete…' });
  return items;
}

/** Merge with…: the merge page, this person filled in as the one to keep (coordinator, 2026-12-12). */
export const mergeWithUrl = (individualId: string) => `/admin/merge?keep=${encodeURIComponent(individualId)}`;

/** A possible duplicate (#498): the merge page with both filled in, the one from SRP kept (the other way round is refused). */
export const mergePairUrl = (keepId: string, removeId: string) => `${mergeWithUrl(keepId)}&remove=${encodeURIComponent(removeId)}`;

/** The person kept, as the merge page holds a picked person, from their details; null without a cluster to merge in. */
export function mergeKeepPerson(d: PersonDetails): { cluster: string; person: AdminPerson } | null {
  const place = d.individual.place;
  // A cluster's own place has no cluster: it is the cluster.
  const cluster = place?.type === 'CLUSTER' ? place.name : place?.cluster;
  if (!place || !cluster) return null;
  return {
    cluster,
    person: {
      individual: d.individual, ageCategory: d.individual.ageCategory ?? null,
      placePath: [place.cluster, place.locality, place.name].filter((x): x is string => Boolean(x)),
      hasAccess: false, pendingInvitation: null, address: d.address ?? null,
    } as AdminPerson,
  };
}

// Where the "⋯" menu opens (fixed position): below the button when its rows fit, else above, else from the top of the
// screen with a scroll. Rows are 44px tall, plus 8px of padding; 4px from the button and 8px from the screen's edge.
export const MENU_ROW = 44;
export function menuPlacement(button: { top: number; bottom: number }, viewport: number, rows: number):
  { top: number; maxHeight?: number } | { bottom: number } {
  const height = rows * MENU_ROW + 8;
  if (button.bottom + 4 + height <= viewport - 8) return { top: button.bottom + 4 };
  if (button.top - 4 - height >= 8) return { bottom: viewport - button.top + 4 };
  return { top: 8, maxHeight: viewport - 16 };
}

// Where Move / Add to a nucleus offers to take them (Q191): the Neighborhoods (each has a place of its own) in their
// cluster, by name, without the one they are at. The server decides each move (canMove is only "somewhere").
export function moveChoices(rows: { nucleus: string; nucleusType: string; cluster: string }[], cluster: string, current: string | null): string[] {
  return rows.filter(r => r.cluster === cluster && r.nucleusType === 'Neighborhood' && r.nucleus !== current)
    .map(r => r.nucleus).sort((a, b) => a.localeCompare(b));
}

// Edit details' Neighborhood (Q191 part C). chosen is what the user picked, null until they pick; the drop-down shows
// where they are otherwise, so a re-read that moves them changes what is shown, never what is saved. moveTo is set
// only for a pick other than where they are (coordinator's review of #396).
export function neighborhoodChoice(chosen: string | null, current: string | null): { value: string; moveTo: string | null } {
  const value = chosen || current || '';
  return { value, moveTo: chosen && chosen !== current ? chosen : null };
}

// Ask what we hold about an address only when it's new, or when they're in no nucleus yet: opening Edit asks nothing.
export function askAddressNucleus(typed: string, saved: string, current: string | null): boolean {
  const t = typed.trim();
  return t !== '' && (t !== saved.trim() || current === null);
}

// A suggestion belongs to the address it was asked for: shown only while that's what is typed.
export function shownSuggestion(s: { address: string; nucleus: string | null } | null, typed: string): string | null {
  return s && s.address === typed.trim() ? s.nucleus : null;
}

// The hide lines under a person's name, from PersonDetails.hides (cluster-notebook #435), the same on every screen:
// the page's own first, as "Hidden by …"; any other names its nucleus.
export function hideLines(d: PersonDetails | null | undefined, here: string | null): string[] {
  const hides = d?.hides ?? [];
  return [...hides.filter(h => h.nucleus.name === here), ...hides.filter(h => h.nucleus.name !== here)]
    .map(h => hideNote(h, h.nucleus.name === here ? undefined : h.nucleus.name));
}

// Their roles at a nucleus and the ones the user may change (PersonDetails.rolesAt, cluster-notebook #435).
export function rolesHeldAt(d: PersonDetails | null | undefined, nucleus: string | null): { roles: string[]; changeable: string[] } {
  const at = nucleus ? d?.rolesAt?.find(r => r.nucleus.name === nucleus) : undefined;
  return { roles: at?.roles ?? [], changeable: at?.changeable ?? [] };
}

// Home's "+ Add" (coordinator 2026-12-12): Person… first, then Neighborhood…, in that order; with one, straight to it.
export function addMenu(canPerson: boolean, canNucleus: boolean): { key: 'person' | 'nucleus'; label: string }[] {
  return [
    ...(canPerson ? [{ key: 'person' as const, label: 'Person…' }] : []),
    ...(canNucleus ? [{ key: 'nucleus' as const, label: 'Neighborhood…' }] : []),
  ];
}
