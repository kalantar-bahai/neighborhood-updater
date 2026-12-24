import { apiFetch, readJson, sendJson } from '@/lib/apiClient';
import { workersReadUrl, workersWriteBody } from '@/lib/savePayloads';
import { moveResultError, nextRoleIds, type PersonRow } from '@/lib/people';
import type { Caution, PersonArchive } from '@/lib/clusterNotebook';
import type { Details, Moves } from './shared';
import { type AddressBook, roleLabel, rolesToClear, moveChoices } from '@kalantar-bahai/activity-ui';

// The People card's requests. State, and dropping stale answers, stay in PeopleCard.

export const SINGLE_ROLES = ['contact'];

// Everyone on the card, and where a person can be moved.
// includeChildren: a parent page's "including" view (#189), each row saying which nucleus it belongs to.
export function fetchPeople(nucleus: string, includeChildren = false): Promise<{ people: PersonRow[]; move?: Moves; addressBook?: AddressBook }> {
  return apiFetch(`/api/people?nucleus=${encodeURIComponent(nucleus)}${includeChildren ? '&includeChildren=1' : ''}`)
    .then(res => readJson(res, 'Failed to load people'));
}

// One person's details. Never throws: a failure comes back as status 'error'. With no nucleus (Home's person search,
// #220), the server decides who may read them.
export async function fetchDetails(nucleus: string | null, personId: string): Promise<Details> {
  let next: Details;
  try {
    const at = nucleus === null ? '' : `nucleus=${encodeURIComponent(nucleus)}&`;
    const res = await apiFetch(`/api/person-details?${at}individualId=${encodeURIComponent(personId)}`);
    if (res.status === 404) {
      next = { personId, status: 'none' };
    } else if (res.ok) {
      next = { personId, status: 'ok', details: (await res.json()).details };
    } else {
      const data = await res.json().catch(() => ({}));
      next = { personId, status: 'error', error: data.error || "Couldn't load details" };
    }
  } catch (e: unknown) {
    next = { personId, status: 'error', error: e instanceof Error ? e.message : String(e) };
  }
  return next;
}

// Move one person to a location. Throws when the move fails or is refused at once.
export async function postMove(nucleus: string, individualId: string, locationId: string) {
  const res = await sendJson('/api/move', 'POST', { nucleus, individualId, locationId });
  const data = await readJson(res, 'The move failed');
  const refused = moveResultError(data.result);
  if (refused) throw new Error(refused);
}

// Set one person on or off a role's list at a nucleus (full-list replace, as /api/workers expects).
// Reads and writes include hidden holders so that unticking a hidden person's role actually removes
// them (a default write keeps hidden holders missing from the list).
export async function writeRole(nucleus: string, role: string, personId: string, on: boolean) {
  const res = await apiFetch(workersReadUrl(nucleus, role));
  const data = await readJson(res, `Failed to load ${roleLabel(role).label}`);
  const currentIds = (data.workers as { id: string }[]).map(w => w.id);
  const personIds = nextRoleIds(currentIds, personId, on, SINGLE_ROLES.includes(role));
  const post = await sendJson('/api/workers', 'POST', workersWriteBody(nucleus, role, personIds, true));
  await readJson(post, `Failed to save ${roleLabel(role).label}`);
}

// Hide or unhide one person at a nucleus. Returns them as they now are there.
export async function postHide(nucleus: string, individualId: string, hidden: boolean, reason?: string): Promise<PersonRow> {
  const res = await sendJson('/api/hide', 'POST', { nucleus, individualId, hidden, ...(reason ? { reason } : {}) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || (hidden ? "Couldn't hide" : "Couldn't unhide"));
  return data.person;
}

// The roles a person holds at another nucleus that the caller may clear there. Empty when that
// nucleus can't be read (the question is then skipped and their roles stay).
export async function rolesAt(nucleus: string, personId: string): Promise<string[]> {
  try {
    const res = await apiFetch(`/api/people?nucleus=${encodeURIComponent(nucleus)}`);
    if (!res.ok) return [];
    const data = await res.json() as { people: PersonRow[]; editableRoles: string[] };
    const held = data.people.find(p => p.id === personId)?.roles ?? [];
    return rolesToClear(held, r => data.editableRoles.includes(r), false);
  } catch {
    return [];
  }
}

// Set (warning given) or clear (null) a person's caution (stage 5), apart from the main Save. Returns the caution now
// set, or null once cleared; throws with the server's words on a refusal.
export async function saveCaution(nucleus: string | null, individualId: string, set: { warning: string; reason: string } | null): Promise<Caution | null> {
  const res = set
    ? await sendJson('/api/person-caution', 'POST', { ...(nucleus === null ? {} : { nucleus }), individualId, warning: set.warning, reason: set.reason })
    : await sendJson('/api/person-caution', 'DELETE', { ...(nucleus === null ? {} : { nucleus }), individualId });
  const data = await readJson(res, set ? "Couldn't save the caution" : "Couldn't remove the caution");
  return set ? data.caution : null;
}

// Archive (true) or unarchive (false) a person (owner's Q172). `name` words a refusal; throws with the server's words.
// newContact: the member to make their family's contact first (CONTACT_MUST_STAY).
export async function sendArchive(individualId: string, name: string, archive: boolean,
  newContact: { householdId: string; individualId: string } | null = null): Promise<PersonArchive> {
  const res = await sendJson('/api/person-archive', archive ? 'POST' : 'DELETE', { individualId, name, ...(newContact ? { newContact } : {}) });
  return (await readJson(res, archive ? "Couldn't archive this person" : "Couldn't unarchive this person")).archive;
}

// The Neighborhoods someone can be moved to in their cluster (moveChoices), for Move and Edit details' Neighborhood.
export async function fetchMoveChoices(cluster: string, current: string | null): Promise<string[]> {
  const res = await apiFetch('/api/initial-data');
  const data = await readJson(res, "Couldn't load the neighborhoods.") as { rows?: { nucleus: string; nucleusType: string; cluster: string }[] };
  return moveChoices(data.rows ?? [], cluster, current);
}
