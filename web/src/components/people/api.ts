import type { AddressBook } from '@/lib/addressGroups';
import { readJson, sendJson } from '@/lib/apiClient';
import { workersReadUrl, workersWriteBody } from '@/lib/savePayloads';
import { moveResultError, nextRoleIds, roleLabel, rolesToClear, type PersonRow } from '@/lib/people';
import type { Caution, PersonArchive, PersonDetails } from '@/lib/clusterNotebook';
import { SaveError, saveAnswerError, type PersonDetailsPatch } from '@/lib/personEdit';
import type { Details, Moves } from './shared';
import type { EntryChoice } from '@/lib/itemEntries';
import { moveChoices } from '@/lib/personActions';
import { placeOf } from '@/lib/addPerson';

// The People card's requests. State, and dropping stale answers, stay in PeopleCard.

export const SINGLE_ROLES = ['contact'];

// Everyone on the card, and where a person can be moved.
// includeChildren: a parent page's "including" view (#189), each row saying which nucleus it belongs to.
export function fetchPeople(nucleus: string, includeChildren = false): Promise<{ people: PersonRow[]; move?: Moves; addressBook?: AddressBook }> {
  return fetch(`/api/people?nucleus=${encodeURIComponent(nucleus)}${includeChildren ? '&includeChildren=1' : ''}`)
    .then(res => readJson(res, 'Failed to load people'));
}

// One person's details. Never throws: a failure comes back as status 'error'. With no nucleus (Home's person search,
// #220), the server decides who may read them.
export async function fetchDetails(nucleus: string | null, personId: string): Promise<Details> {
  let next: Details;
  try {
    const at = nucleus === null ? '' : `nucleus=${encodeURIComponent(nucleus)}&`;
    const res = await fetch(`/api/person-details?${at}individualId=${encodeURIComponent(personId)}`);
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
  const res = await fetch(workersReadUrl(nucleus, role));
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
    const res = await fetch(`/api/people?nucleus=${encodeURIComponent(nucleus)}`);
    if (!res.ok) return [];
    const data = await res.json() as { people: PersonRow[]; editableRoles: string[] };
    const held = data.people.find(p => p.id === personId)?.roles ?? [];
    return rolesToClear(held, r => data.editableRoles.includes(r), false);
  } catch {
    return [];
  }
}

// Save one person's changed details in one call (Edit details). Throws SaveError: 'offline' when nothing was
// sent, 'unconfirmed' when no answer came back, 'refused' with the server's words and code otherwise.
// moveToNucleus: a new neighborhood chosen in Edit details, saved in the same call (all or nothing, Q191 part C).
export async function saveDetails(nucleus: string | null, individualId: string, patch: PersonDetailsPatch, moveToNucleus: string | null = null): Promise<PersonDetails> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new SaveError('offline');
  let res: Response;
  try {
    res = await sendJson('/api/person-details', 'PATCH', { ...(nucleus === null ? {} : { nucleus }), individualId, patch, ...(moveToNucleus ? { moveToNucleus } : {}) });
  } catch {
    throw new SaveError('unconfirmed');
  }
  const data = await res.json().catch(() => null);
  const failed = saveAnswerError(res.status, data);
  if (failed) throw failed;
  return data.details;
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

// Quick fill for an item of entries by year (cluster-notebook #206). Null when it can't be had (refused, offline or
// failed): Edit details then offers typing the entry in, which always works.
async function entryQuickFill<T>(query: string, key: 'years' | 'choices'): Promise<T | null> {
  try {
    const res = await fetch(`/api/item-entries?${query}`);
    if (!res.ok) return null;
    return ((await res.json())[key] as T) ?? null;
  } catch {
    return null;
  }
}
export const fetchEntryYears = (definitionId: string) =>
  entryQuickFill<number[]>(`definitionId=${encodeURIComponent(definitionId)}`, 'years');
export const fetchEntryChoices = (definitionId: string, year: number) =>
  entryQuickFill<EntryChoice[]>(`definitionId=${encodeURIComponent(definitionId)}&year=${year}`, 'choices');

// The Neighborhoods someone can be moved to in their cluster (moveChoices), for Move and Edit details' Neighborhood.
export async function fetchMoveChoices(cluster: string, current: string | null): Promise<string[]> {
  const res = await fetch('/api/initial-data');
  const data = await readJson(res, "Couldn't load the neighborhoods.") as { rows?: { nucleus: string; nucleusType: string; cluster: string }[] };
  return moveChoices(data.rows ?? [], cluster, current);
}

// The nucleus an address typed for this person belongs to, from what we hold (Q191 part C); null when it can't tell
// or the question fails: it only offers a "Use …" button.
// who: the person, or for someone not made yet (Add person) their cluster.
export async function fetchAddressNucleus(who: { individualId: string } | { cluster: string }, address: string): Promise<string | null> {
  try {
    const res = await sendJson('/api/address-nucleus', 'POST', { ...who, address });
    if (!res.ok) return null;
    const data = await res.json() as { suggestion: { nucleus: { name: string } } | null };
    return data.suggestion?.nucleus.name ?? null;
  } catch {
    return null;
  }
}

// Add person: the form for someone not made yet in a cluster (Add person, coordinator 2026-12-12).
export async function fetchNewPerson(cluster: string): Promise<PersonDetails> {
  const res = await fetch(`/api/person-new?cluster=${encodeURIComponent(cluster)}`);
  return (await readJson(res, "Couldn't open the form.") as { details: PersonDetails }).details;
}

// Add person's one Save: the person with every field and their Neighborhood, all or nothing. Throws SaveError, as
// saveDetails does, so the form shows a refusal by its field.
// place: the Neighborhood drop-down's value, a nucleus or a locality (placeOf).
// note: "How do you know them?", their first note (Q194), in the same all-or-nothing call.
export async function createPersonDetails(cluster: string, patch: PersonDetailsPatch, place: string | null, note = ''): Promise<PersonDetails> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new SaveError('offline');
  let res: Response;
  try {
    res = await sendJson('/api/person-new', 'POST', { cluster, patch, ...placeOf(place), ...(note.trim() ? { note } : {}) });
  } catch {
    throw new SaveError('unconfirmed');
  }
  const data = await res.json().catch(() => null);
  const failed = saveAnswerError(res.status, data);
  if (failed) throw failed;
  return data.details;
}

// The cluster's localities, offered under the neighborhoods for a class, group or study circle (Q195).
export async function fetchLocalities(cluster: string): Promise<{ id: string; name: string }[]> {
  const res = await fetch(`/api/person-new?localities=1&cluster=${encodeURIComponent(cluster)}`);
  return (await readJson(res, "Couldn't load the localities.") as { localities: { id: string; name: string }[] }).localities;
}
