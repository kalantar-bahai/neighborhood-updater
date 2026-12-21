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
