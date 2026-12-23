// Identity card rules for a nucleus's place and type.
// Confirmed with cluster-notebook 2026-11-26: a Neighborhood is always at its own Setting, so it picks a
// Locality (localityId) instead of a Location, until it is in SRP; Neighborhood needs a Locality.

type IdentityControls = {
  // locality: a Neighborhood's Locality select. location: Cluster or a Locality. readonly: neither.
  place: 'locality' | 'location' | 'readonly';
  // null: Type is read-only.
  typeOptions: string[] | null;
};

export function identityControls(input: {
  isHome: boolean;
  inSrp: boolean;
  pending: boolean;
  canChangeIdentity: boolean;
  locationType: string;
  nucleusType?: string;
}): IdentityControls {
  if (!input.canChangeIdentity || input.pending || input.inSrp) return { place: 'readonly', typeOptions: null };
  if (input.isHome) return { place: 'locality', typeOptions: ['Neighborhood', 'Network', 'Population'] };
  // An Area (#199) sits at the Cluster or a Locality (Q202, owner 2026-12-13; confirmed with cluster-notebook the same
  // day, their #472): offered at either, and its place can move between them with the Location select (locationName).
  if (input.locationType !== 'LOCALITY') return { place: 'location', typeOptions: ['', 'Network', 'Population', 'Area'] };
  return { place: 'location', typeOptions: ['', 'Neighborhood', 'Network', 'Population', 'Area'] };
}

type TypeChangePrompt =
  | { kind: 'none' }
  | { kind: 'membersIn'; text: string }
  | { kind: 'residentsOut'; text: string };

export function typeChangePrompt(input: { from: string; to: string; isHome: boolean; memberCount: number }): TypeChangePrompt {
  const { from, to, isHome, memberCount: n } = input;
  if (n <= 0 || from === to) return { kind: 'none' };
  if (to === 'Neighborhood') {
    return { kind: 'membersIn', text: `This nucleus has ${n} member${n === 1 ? '' : 's'}. A Neighborhood's members are its residents.` };
  }
  if (from === 'Neighborhood' && isHome) {
    const text = n === 1
      ? 'Its 1 resident becomes a member. SRP is not changed.'
      : `Its ${n} residents become members. SRP is not changed.`;
    return { kind: 'residentsOut', text };
  }
  return { kind: 'none' };
}

// A nucleus with no type yet (older data) shows "Not set" (spec 2026-11-26); its value stays ''.
export function typeLabel(nucleusType: string): string {
  return nucleusType || 'Not set';
}

// The Parent Nucleus picker's suggestions: nuclei in the same cluster, leaving out this nucleus and everything under it,
// which cluster-notebook refuses (PARENT_CYCLE, PARENT_OTHER_CLUSTER; owner's rules, 2026-11-27), and any the user
// can't edit (PARENT_FORBIDDEN, cluster-notebook #60, 2026-11-27), and every Area: an Area includes nuclei, it never
// parents them (#550, PARENT_IS_AREA). Sorted by name.
export function parentOptions(rows: { nucleus: string; parentNucleus: string; cluster: string; nucleusType?: string }[], nucleus: string, cluster: string, canEdit: (name: string) => boolean): string[] {
  const excluded = new Set([nucleus]);
  // Walk down from this nucleus; the Set stops a loop already in the data.
  for (let grew = true; grew;) {
    grew = false;
    for (const r of rows) {
      if (!excluded.has(r.nucleus) && excluded.has(r.parentNucleus)) { excluded.add(r.nucleus); grew = true; }
    }
  }
  return rows.filter(r => r.cluster === cluster && r.nucleusType !== 'Area' && !excluded.has(r.nucleus) && canEdit(r.nucleus)).map(r => r.nucleus).sort((a, b) => a.localeCompare(b));
}

// The Parent Nucleus picker's list under the box (owner, 2026-11-28: show the options while searching, like
// "+ Add" on the People card). A blank query lists everything; the list stops at `limit`.
export function matchParentChoices(choices: string[], query: string, limit = 8): { shown: string[]; more: boolean } {
  const q = query.trim().toLowerCase();
  const hits = q ? choices.filter(n => n.toLowerCase().includes(q)) : choices;
  return { shown: hits.slice(0, limit), more: hits.length > limit };
}

// What a typed Parent Nucleus commits as: '' to clear, the canonical name for an exact match in any case,
// or null when the text names no choice (the box then goes back to the saved parent).
export function resolveParentInput(choices: string[], text: string): string | null {
  const t = text.trim();
  if (!t) return '';
  return choices.find(n => n.toLowerCase() === t.toLowerCase()) ?? null;
}
