import type { Household, PersonDetails } from '@/lib/clusterNotebook';
import type { MoveTarget } from '@/lib/people';

// Types and the button style shared by PeopleCard and its pieces.

// The person being edited: an existing row, or someone just found or created.
export type Editing = {
  id: string; name: string; roles: string[]; isResident: boolean; isNew: boolean;
  placePath: string; homeNucleus: string | null;
  // Picked while hidden here through "+ Add": Save unhides them first (picking says they belong here).
  unhideFirst: boolean;
  household?: Household | null;
};
// A move waiting for the person to confirm it.
export type PendingMove = {
  personId: string; kind: 'in' | 'out'; to: MoveTarget;
  // The nucleus they are leaving, its roles they hold that the caller may clear, and whether to keep them.
  oldNucleus: string | null; oldName: string; oldRoles: string[]; keep: boolean;
};
export type Moves = { here: MoveTarget | null; out: MoveTarget | null; srpAt: string | null };
// The open person's details. 'none' (a 404: not permitted, or not one of this nucleus's people) shows nothing.
export type Details = { personId: string; status: 'loading' | 'none' | 'error' | 'ok'; details?: PersonDetails; error?: string };
// The "Hide…" confirm for one person, with its reason as typed.
export type HideConfirm = { personId: string; reason: string };

export function btn(background: string, color: string, border = background): React.CSSProperties {
  return { padding: '4px 10px', borderRadius: 6, border: `1px solid ${border}`, background, color, fontSize: 13, cursor: 'pointer' };
}
