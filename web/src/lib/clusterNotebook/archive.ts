import { request } from './request';
import { PERSON_SUMMARY_SELECTION } from './types';
import type { PersonSummary } from './types';

// Archiving a person (owner's Q172). Confirmed with cluster-notebook 2026-12-08 (their #392, archive part A):
// - archivePerson / unarchivePerson are allowed for an Administrator or a CSO of the person's cluster.
// - For someone not in SRP the request comes back DONE with no steps. Someone in SRP is refused with IN_SRP_NOT_YET
//   until their part C, which runs the SRP steps in the worker.
// - Refusals (extensions.code): FORBIDDEN, NOT_FOUND, ALREADY_ARCHIVED, NOT_ARCHIVED, IN_SRP_NOT_YET, MAY_BE_IN_SRP,
//   ON_ITS_WAY_TO_SRP, HAS_LOGIN, MERGE_OPEN, ARCHIVE_OPEN, CONTACT_MUST_STAY (make someone else the contact first).
// - Archived people are left out of lists, searches and counts on their side; rosters and worker lists keep them,
//   marked with archivedAt.
export type ArchiveAction = 'ARCHIVE' | 'UNARCHIVE';
export type ArchiveStatus = 'PENDING' | 'RUNNING' | 'WAITING' | 'DONE' | 'FAILED' | 'ABANDONED';
// HERE: archived in this app only (not in SRP, or before the request reaches SRP). SRP: archived in SRP too.
export type ArchivedIn = 'HERE' | 'SRP';

export interface PersonArchive {
  id: string; individualId: string; action: ArchiveAction; status: ArchiveStatus; code: string | null; message: string | null;
  requestedAt: string; finishedAt: string | null; requestedBy: PersonSummary | null;
  steps: { kind: string; done: boolean; error: string | null }[];
}

const ARCHIVE = `id individualId action status code message requestedAt finishedAt requestedBy { ${PERSON_SUMMARY_SELECTION} } steps { kind done error }`;

export async function archivePerson(individualId: string): Promise<PersonArchive> {
  const query = `mutation ArchivePerson($individualId: String!) { archivePerson(individualId: $individualId) { ${ARCHIVE} } }`;
  return (await request<{ archivePerson: PersonArchive }>(query, { individualId })).archivePerson;
}

export async function unarchivePerson(individualId: string): Promise<PersonArchive> {
  const query = `mutation UnarchivePerson($individualId: String!) { unarchivePerson(individualId: $individualId) { ${ARCHIVE} } }`;
  return (await request<{ unarchivePerson: PersonArchive }>(query, { individualId })).unarchivePerson;
}
