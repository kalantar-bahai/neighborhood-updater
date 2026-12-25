import { apiFetch, readJson, sendJson } from '@/lib/apiClient';
import { personHit } from '@/lib/personSearch';
import type { PersonDetails, PersonMatch } from '@/lib/clusterNotebook';
import { SaveError, placeOf, saveAnswerError, type ActivityClient, type EntryChoice, type Match, type PersonDetailsPatch, type StudyPlace } from '@kalantar-bahai/activity-ui';
import { fetchDetails, fetchMoveChoices, writeRole } from './people/api';

// The person editor's calls (activity-ui's ActivityClient), through this app's own routes.

// Save one person's changed details in one call (Edit details). Throws SaveError: 'offline' when nothing was
// sent, 'unconfirmed' when no answer came back, 'refused' with the server's words and code otherwise.
// moveToNucleus: a new neighborhood chosen in Edit details, saved in the same call (all or nothing, Q191 part C).
async function saveDetails(nucleus: string | null, individualId: string, patch: PersonDetailsPatch, moveToNucleus: string | null = null): Promise<PersonDetails> {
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

// Quick fill for an item of entries by year (cluster-notebook #206). Null when it can't be had (refused, offline or
// failed): Edit details then offers typing the entry in, which always works.
async function entryQuickFill<T>(query: string, key: 'years' | 'choices'): Promise<T | null> {
  try {
    const res = await apiFetch(`/api/item-entries?${query}`);
    if (!res.ok) return null;
    return ((await res.json())[key] as T) ?? null;
  } catch {
    return null;
  }
}

export const personClient: Pick<ActivityClient, 'personDetails' | 'saveDetails' | 'newPersonTemplate' | 'createPerson' | 'moveChoices' | 'addressNucleus'
  | 'localities' | 'entryYears' | 'entryChoices' | 'findPeople' | 'writeRole' | 'circleCreatePlaces'> = {
  personDetails: fetchDetails,
  saveDetails,
  // Add person: the form for someone not made yet in a cluster (Add person, coordinator 2026-12-12).
  newPersonTemplate: async cluster => {
    const res = await apiFetch(`/api/person-new?cluster=${encodeURIComponent(cluster)}`);
    return (await readJson(res, "Couldn't open the form.") as { details: PersonDetails }).details;
  },
  // Add person's one Save: the person with every field and their Neighborhood, all or nothing. Throws SaveError, as
  // saveDetails does, so the form shows a refusal by its field.
  // place: the Neighborhood drop-down's value, a nucleus or a locality (placeOf).
  createPerson: async (cluster, patch, place) => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new SaveError('offline');
    let res: Response;
    try {
      res = await sendJson('/api/person-new', 'POST', { cluster, patch, ...placeOf(place) });
    } catch {
      throw new SaveError('unconfirmed');
    }
    const data = await res.json().catch(() => null);
    const failed = saveAnswerError(res.status, data);
    if (failed) throw failed;
    return data.details;
  },
  moveChoices: fetchMoveChoices,
  // The nucleus an address typed for this person belongs to, from what we hold (Q191 part C); null when it can't tell
  // or the question fails: it only offers a "Use …" button.
  // who: the person, or for someone not made yet (Add person) their cluster.
  addressNucleus: async (who, address) => {
    try {
      const res = await sendJson('/api/address-nucleus', 'POST', { ...who, address });
      if (!res.ok) return null;
      const data = await res.json() as { suggestion: { nucleus: { name: string } } | null };
      return data.suggestion?.nucleus.name ?? null;
    } catch {
      return null;
    }
  },
  // The cluster's localities, offered under the neighborhoods for a class, group or study circle (Q195).
  localities: async cluster => {
    const res = await apiFetch(`/api/person-new?localities=1&cluster=${encodeURIComponent(cluster)}`);
    return (await readJson(res, "Couldn't load the localities.") as { localities: { id: string; name: string }[] }).localities;
  },
  entryYears: definitionId => entryQuickFill<number[]>(`definitionId=${encodeURIComponent(definitionId)}`, 'years'),
  entryChoices: (definitionId, year): Promise<EntryChoice[] | null> =>
    entryQuickFill<EntryChoice[]>(`definitionId=${encodeURIComponent(definitionId)}&year=${year}`, 'choices'),
  // People the name may already be: Home's search. Rejects when it fails (Add person then shows none).
  findPeople: async (query): Promise<Match[]> => {
    const res = await apiFetch(`/api/people-search?search=${encodeURIComponent(query)}`);
    if (!res.ok) throw new Error('Search failed');
    const d = await res.json() as { people: PersonMatch[] };
    return d.people.map(m => ({ ...personHit(m) }));
  },
  writeRole,
  // Where a tutor may add someone (a tutor's Add person; this app's own users are editors, but the client is whole).
  circleCreatePlaces: async () => {
    const res = await apiFetch('/api/person-new/places');
    return (await readJson(res, "Couldn't load the places.") as { places: StudyPlace[] }).places;
  },
};
