// The request bodies the page sends when it saves. Pure, so the exact shapes can be tested: each save
// sends only the fields the user edited (a missing key means "leave alone", null means "cleared").

type ActivityKey = 'ccs' | 'jygs' | 'scs' | 'devotionals';
type ActivityNumericField = 'act' | 'part' | 'fof';

// One flat field, e.g. totalPop or narrative.
export const fieldFragment = (key: string, value: unknown): Record<string, unknown> => ({ [key]: value });

// Nested under identity; each is sent on its own.
export const typeFragment = (nucleusType: string): Record<string, unknown> => ({ identity: { nucleusType } });
export const typeWithMembersFragment = (choice: 'MOVE_IN' | 'END'): Record<string, unknown> =>
  ({ identity: { nucleusType: 'Neighborhood', membersOnTypeChange: choice } });
export const renameFragment = (name: string): Record<string, unknown> => ({ identity: { name } });
export const parentNucleusFragment = (parentNucleus: string): Record<string, unknown> => ({ identity: { parentNucleus } });

// One activity cell only; the other cells of the row are left alone.
export const activityFragment = (
  actKey: ActivityKey, field: ActivityNumericField, value: unknown,
): Record<string, unknown> => ({ activities: { [actKey]: { [field]: value } } });

// POST /api/nucleus body for any of the fragments above.
export const nucleusSaveBody = (name: string, fragment: Record<string, unknown>): string =>
  JSON.stringify({ name, formData: fragment });

// GET /api/workers, as the People card reads a role's full list (hidden holders included).
export const workersReadUrl = (nucleus: string, role: string): string =>
  `/api/workers?nucleus=${encodeURIComponent(nucleus)}&type=${encodeURIComponent(role)}&includeHidden=1`;

// POST /api/workers body: the full list for one role. The People card always sets includesHidden; the
// worker list modal sets it only for a single-person role.
export const workersWriteBody = (
  nucleus: string, role: string, personIds: string[], includesHidden: boolean,
): string => JSON.stringify({ nucleus, type: role, personIds, ...(includesHidden ? { includesHidden: true } : {}) });
