import { request } from './request';
import { PERSON_SUMMARY_SELECTION } from './types';
import type { PersonSummary } from './types';

// Admin → People not in SRP, "Push to SRP" (owner 2026-12-14; cluster-notebook #478). One request sends a person and
// everyone in their household not yet in SRP. The blockers and who would go are read for one person (adminPerson), on
// the tap: they cost several queries each, so never on the list.
export type SrpSendBlockerCode = 'MISSING_FIRST_NAME' | 'MISSING_FAMILY_NAME' | 'MISSING_SEX' | 'MISSING_BIRTHDATE' | 'MISSING_LOCALITY'
  | 'POSSIBLE_DUPLICATE' | 'CONTACT_HAS_NO_ADDRESS' | 'HOUSEHOLD_PROBLEM';
// person: whom it is about. people: others it names (MISSING_LOCALITY: the contact, when it's the contact's place;
// POSSIBLE_DUPLICATE: the person in SRP; CONTACT_HAS_NO_ADDRESS: the contact). Any blocker: nobody is sent.
export interface SrpSendBlocker { code: SrpSendBlockerCode | string; message: string; person: PersonSummary; people: PersonSummary[] }
export type SrpSendStatus = 'WAITING' | 'SENDING' | 'CREATED' | 'STOPPED' | 'OUTCOME_UNKNOWN' | 'CANCELLED';
export type SrpSendPersonStatus = 'WAITING' | 'SENDING' | 'CREATED' | 'REFUSED' | 'NOT_SENT' | 'OUTCOME_UNKNOWN' | 'NOT_CREATED' | 'CANCELLED';
// lookupsLeft false with OUTCOME_UNKNOWN: an Administrator has to settle it, after looking in SRP.
// reason: SRP's own words when SRP refused the save, else null; message stays the raw text (confirmed with
// cluster-notebook 2026-12-18, their #497). SRP's words may name the person: shown only, never logged or kept.
export interface SrpSendPerson {
  individual: PersonSummary; status: SrpSendPersonStatus; atContact: boolean; code: string | null; message: string | null;
  reason: string | null; lookupsLeft: boolean; settledBy: PersonSummary | null; mismatchedFields: string[];
}
export interface SrpPersonSend {
  id: string; status: SrpSendStatus; code: string | null; message: string | null; requestedAt: string;
  requestedBy: PersonSummary | null; finishedAt: string | null; people: SrpSendPerson[];
}
// srpSendPeople: who a send would include now, the contact first; empty once in SRP. srpSend: the latest request that
// includes them, null if none.
export interface AdminPersonSend {
  individual: PersonSummary; srpSendPeople: PersonSummary[]; srpSendBlockers: SrpSendBlocker[]; srpSend: SrpPersonSend | null;
}

const P = `{ ${PERSON_SUMMARY_SELECTION} }`;
const SEND_SELECTION = `id status code message requestedAt requestedBy ${P} finishedAt people { individual ${P} status atContact code message reason lookupsLeft settledBy ${P} mismatchedFields }`;

// Null for an unknown id; FORBIDDEN unless the caller administers the person's cluster.
export async function getAdminPersonSend(individualId: string): Promise<AdminPersonSend | null> {
  const query = `
    query AdminPersonSend($individualId: String!) {
      adminPerson(individualId: $individualId) {
        individual ${P} srpSendPeople ${P} srpSendBlockers { code message person ${P} people ${P} } srpSend { ${SEND_SELECTION} }
      }
    }
  `;
  return (await request<{ adminPerson: AdminPersonSend | null }>(query, { individualId })).adminPerson;
}

// Each works on the request the person is in, and returns it.
export async function sendPersonToSrp(individualId: string): Promise<SrpPersonSend> {
  const m = `mutation SendPersonToSrp($individualId: String!) { sendPersonToSrp(individualId: $individualId) { ${SEND_SELECTION} } }`;
  return (await request<{ sendPersonToSrp: SrpPersonSend }>(m, { individualId })).sendPersonToSrp;
}
export async function cancelSendPersonToSrp(individualId: string): Promise<SrpPersonSend> {
  const m = `mutation CancelSendPersonToSrp($individualId: String!) { cancelSendPersonToSrp(individualId: $individualId) { ${SEND_SELECTION} } }`;
  return (await request<{ cancelSendPersonToSrp: SrpPersonSend }>(m, { individualId })).cancelSendPersonToSrp;
}
// Administrator only, per person, after OUTCOME_UNKNOWN with no lookups left: they were not created in SRP.
export async function settleSendPersonToSrp(individualId: string): Promise<SrpPersonSend> {
  const m = `mutation SettleSendPersonToSrp($individualId: String!, $notCreated: Boolean!) { settleSendPersonToSrp(individualId: $individualId, notCreated: $notCreated) { ${SEND_SELECTION} } }`;
  return (await request<{ settleSendPersonToSrp: SrpPersonSend }>(m, { individualId, notCreated: true })).settleSendPersonToSrp;
}
