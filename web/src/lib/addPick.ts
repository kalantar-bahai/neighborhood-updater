// Q208 (owner 2026-12-14): what follows a pick through + Add on a nucleus's People card, by where the person really
// lives, so nobody takes a second step to say what is already so.
// made: just made in the Add person form (else found, or picked under "Already here?"). homeNucleus: the neighborhood
// they live in, null at the cluster or a locality. can: whether the user could tick Resident (there is somewhere to
// move them, and they may) or Member themselves; a box is ticked for them only where they could.
export type AddStep = { kind: 'done' } | { kind: 'edit'; isResident: boolean; resident: boolean; roles: string[] };

export function afterAddPick(p: { made: boolean; homeNucleus: string | null }, here: { nucleus: string; isHome: boolean },
  can: { resident: boolean; member: boolean }): AddStep {
  // Made here, in this neighborhood: already a resident. Nothing more to ask; roles are added by tapping their name.
  if (p.made && here.isHome && p.homeNucleus === here.nucleus) return { kind: 'done' };
  // Made on a Network, Population or Area: being added here means being a member.
  if (p.made && !here.isHome) return { kind: 'edit', isResident: false, resident: false, roles: can.member ? ['member'] : [] };
  if (here.isHome && p.homeNucleus === here.nucleus) return { kind: 'edit', isResident: true, resident: true, roles: [] };
  // No neighborhood yet, on a home nucleus: they come to live here (the move, and its question, as today).
  if (here.isHome && p.homeNucleus === null) return { kind: 'edit', isResident: false, resident: can.resident, roles: [] };
  // Living in another neighborhood: ticking Resident moves them and their household, so it's left to the user.
  return { kind: 'edit', isResident: false, resident: false, roles: [] };
}
