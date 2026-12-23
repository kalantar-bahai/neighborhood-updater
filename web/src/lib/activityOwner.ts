import type { OwnerShown } from './participation';

// Whose page an activity screen is on (#538): a nucleus's, by name, or a locality's or cluster's, by id. The same shape as
// a gathering space's owner (OwnerShown), so the person search and the space screens take it too.
export function ownerParam(owner: OwnerShown): string {
  return 'nucleus' in owner ? `nucleus=${encodeURIComponent(owner.nucleus)}` : `place=${encodeURIComponent(owner.place)}`;
}

export function ownerBody(owner: OwnerShown): { nucleus: string } | { place: string } {
  return 'nucleus' in owner ? { nucleus: owner.nucleus } : { place: owner.place };
}

export function ownerName(owner: OwnerShown): string {
  return 'nucleus' in owner ? owner.nucleus : owner.name;
}

// The nucleus a person's details are read at, null on a place's page.
export function ownerNucleus(owner: OwnerShown): string | null {
  return 'nucleus' in owner ? owner.nucleus : null;
}

// A new activity on an Area's page (#550; confirmed with cluster-notebook 2026-12-22): the drop-down's value is
// "nucleus:<name>" (one it includes, created there as on its own page), "locality:<id>" (a cluster Area's locality,
// created at that place) or '' (none). None on a locality Area is the Area itself, which cluster-notebook puts at its
// locality; on a cluster Area it must be chosen (null: ask).
export function areaChoiceBody(choice: string, area: { nucleus: string }, clusterArea: boolean): { nucleus: string } | { place: string } | null {
  if (choice.startsWith('nucleus:')) return { nucleus: choice.slice('nucleus:'.length) };
  if (choice.startsWith('locality:')) return { place: choice.slice('locality:'.length) };
  return clusterArea ? null : { nucleus: area.nucleus };
}
