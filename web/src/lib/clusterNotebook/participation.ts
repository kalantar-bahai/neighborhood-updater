import type { SpaceOwner } from '../participation';
import { request } from './request';
import { PERSON_SUMMARY_SELECTION } from './types';
import type { PersonSummary } from './types';

// ---- Participation spaces ----
// Confirmed with cluster-notebook 2026-11-27 (#66). `Date` is ISO YYYY-MM-DD; SpaceMode is a GraphQL enum.

export type SpaceMode = 'EACH_TIME' | 'RUNNING';
export interface SpaceKind { key: string; label: string }
export interface ParticipationRecord { id: string; date: string; count: number; note: string | null; people: (PersonSummary & { archivedAt?: string | null })[]; createdAt: string; updatedAt: string }
export interface ParticipationSpace {
  id: string; name: string; kind: string; mode: SpaceMode; createdAt: string; archivedAt: string | null;
  recordCount: number; total: number; latestRecord: ParticipationRecord | null;
  // A locality's Nineteen Day Feast and Holy Days always exist: never archived, and their kind stays (their #537).
  required?: boolean;
}
interface SpacePeople { recordCount: number; people: { individual: PersonSummary & { archivedAt?: string | null }; records: number }[] }
export type SpaceDetail = ParticipationSpace & { records: ParticipationRecord[]; people: SpacePeople };

// archivedAt: archived people stay on records, marked (owner's Q172; confirmed with cluster-notebook 2026-12-08).
const SPACE_RECORD_SELECTION = `id date count note people { ${PERSON_SUMMARY_SELECTION} archivedAt } createdAt updatedAt`;
const SPACE_SELECTION = `id name kind mode required createdAt archivedAt recordCount total latestRecord { ${SPACE_RECORD_SELECTION} }`;

export async function getSpaceKinds(): Promise<SpaceKind[]> {
  const data = await request<{ spaceKinds: SpaceKind[] }>(`query GetSpaceKinds { spaceKinds { key label } }`, {});
  return data.spaceKinds;
}

// Spaces belong to a nucleus (asked by name) or to a locality or cluster (by id; agreed with cluster-notebook
// 2026-12-19, their #537). The rest of a query is the same for both.
const asked = (o: SpaceOwner) => 'nucleus' in o
  ? { variable: '$name: String!', field: 'nucleus(name: $name)', values: { name: o.nucleus } }
  : { variable: '$id: String!', field: 'place(id: $id)', values: { id: o.place } };
type OwnerAnswer<T> = { nucleus?: T | null; place?: T | null };

// null: unknown nucleus or place. id: the owner's own, for making a space there.
export async function getParticipationSpaces(owner: SpaceOwner, includeArchived = false): Promise<{ id: string; spaces: ParticipationSpace[] } | null> {
  const { variable, field, values } = asked(owner);
  const query = `
    query GetParticipationSpaces(${variable}, $includeArchived: Boolean) {
      ${field} { id participationSpaces(includeArchived: $includeArchived) { ${SPACE_SELECTION} } }
    }
  `;
  const data = await request<OwnerAnswer<{ id: string; participationSpaces: ParticipationSpace[] }>>(query, { ...values, includeArchived });
  const found = data.nucleus ?? data.place;
  return found ? { id: found.id, spaces: found.participationSpaces } : null;
}

// There is no single-space query, so this asks for every space (archived too, so an archived one can still be
// opened) with its records and people, then picks by id. Resolving records for every space is acceptable at
// tens of spaces per nucleus. null when the id is absent.
export async function getParticipationSpace(owner: SpaceOwner, spaceId: string, since: string, limit = 20, offset = 0): Promise<SpaceDetail | null> {
  const { variable, field, values } = asked(owner);
  const query = `
    query GetParticipationSpace(${variable}, $since: Date!, $limit: Int, $offset: Int) {
      ${field} {
        participationSpaces(includeArchived: true) {
          ${SPACE_SELECTION}
          records(limit: $limit, offset: $offset) { ${SPACE_RECORD_SELECTION} }
          people(since: $since) { recordCount people { individual { ${PERSON_SUMMARY_SELECTION} archivedAt } records } }
        }
      }
    }
  `;
  const data = await request<OwnerAnswer<{ participationSpaces: SpaceDetail[] }>>(query, { ...values, since, limit, offset });
  return (data.nucleus ?? data.place)?.participationSpaces.find(s => s.id === spaceId) ?? null;
}

export async function createParticipationSpace(owner: SpaceOwner, ownerId: string, name: string, kind: string, mode: SpaceMode): Promise<ParticipationSpace> {
  const at = 'nucleus' in owner ? 'nucleusId' : 'placeId';
  const query = `
    mutation CreateParticipationSpace($${at}: String!, $name: String!, $kind: String!, $mode: SpaceMode!) {
      createParticipationSpace(${at}: $${at}, name: $name, kind: $kind, mode: $mode) { ${SPACE_SELECTION} }
    }
  `;
  const data = await request<{ createParticipationSpace: ParticipationSpace }>(query, { [at]: ownerId, name, kind, mode });
  return data.createParticipationSpace;
}

export async function updateParticipationSpace(id: string, patch: { name?: string; kind?: string; archived?: boolean }): Promise<ParticipationSpace> {
  const query = `
    mutation UpdateParticipationSpace($id: String!, $name: String, $kind: String, $archived: Boolean) {
      updateParticipationSpace(id: $id, name: $name, kind: $kind, archived: $archived) { ${SPACE_SELECTION} }
    }
  `;
  // Only keys present in the patch are sent, so unspecified fields stay as they are.
  const data = await request<{ updateParticipationSpace: ParticipationSpace }>(query, { id, ...patch });
  return data.updateParticipationSpace;
}

export async function createParticipationRecord(spaceId: string, input: { date: string; count: number; note?: string | null; personIds?: string[] }): Promise<ParticipationRecord> {
  const query = `
    mutation CreateParticipationRecord($spaceId: String!, $date: Date!, $count: Int!, $note: String, $personIds: [String!]) {
      createParticipationRecord(spaceId: $spaceId, date: $date, count: $count, note: $note, personIds: $personIds) { ${SPACE_RECORD_SELECTION} }
    }
  `;
  const data = await request<{ createParticipationRecord: ParticipationRecord }>(query, { spaceId, ...input });
  return data.createParticipationRecord;
}

export async function updateParticipationRecord(id: string, patch: { date?: string; count?: number; note?: string | null; personIds?: string[] }): Promise<ParticipationRecord> {
  const query = `
    mutation UpdateParticipationRecord($id: String!, $date: Date, $count: Int, $note: String, $personIds: [String!]) {
      updateParticipationRecord(id: $id, date: $date, count: $count, note: $note, personIds: $personIds) { ${SPACE_RECORD_SELECTION} }
    }
  `;
  // Only given fields change; `note: null` clears the note and `personIds` replaces the list.
  const data = await request<{ updateParticipationRecord: ParticipationRecord }>(query, { id, ...patch });
  return data.updateParticipationRecord;
}

export async function deleteParticipationRecord(id: string): Promise<boolean> {
  const data = await request<{ deleteParticipationRecord: boolean }>(
    `mutation DeleteParticipationRecord($id: String!) { deleteParticipationRecord(id: $id) }`, { id });
  return data.deleteParticipationRecord;
}
