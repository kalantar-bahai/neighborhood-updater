import { request } from './request';
import { PERSON_NAME_SELECTION, PERSON_SUMMARY_SELECTION } from './types';
import type { PersonName } from './types';

// Confirmed with cluster-notebook 2026-11-27 (their PR #62): contact is null when the contact is unreadable to the
// caller. address is filled only on Nucleus.namedHouseholds and is always null on PersonSummary.household, where a
// null household means the person is in none.
export type HouseholdMember = PersonName & { inSrp: boolean };
// Confirmed with cluster-notebook 2026-11-27: srpState is IN_SRP, WAITING (some member is waiting to reach SRP) or LOCAL_ONLY.
export type HouseholdSrpState = 'IN_SRP' | 'WAITING' | 'LOCAL_ONLY';
export interface Household {
  id: string; contact: HouseholdMember | null; members: HouseholdMember[]; size: number; address: string | null;
  srpState: HouseholdSrpState;
  // Confirmed with cluster-notebook 2026-11-27 (PR #67): null unless SRP didn't take the change; srpState stays WAITING meanwhile.
  srpProblem: string | null;
  // Confirmed with cluster-notebook 2026-12-03 (their #241/#242): why SRP can't take it yet (CONTACT_HAS_NO_ADDRESS,
  // PERSON_CREATE_OFF, PERSON_DETAILS_MISSING, POSSIBLE_DUPLICATE, NO_CONTACT), or null.
  srpWaitingReason: string | null;
  // Confirmed with cluster-notebook 2026-12-03 (their #243): who the reason is about (the person to edit, the person not
  // in SRP, or the contact), and for POSSIBLE_DUPLICATE the person already in SRP. Null when the caller may not read
  // that person, or for other reasons.
  srpWaitingPerson: WaitingPerson | null;
  srpWaitingMatch: WaitingPerson | null;
  // Who left it and SRP doesn't have that yet, those the caller may read; read with a nucleus's named households only.
  leaving?: LeavingHousehold[];
}
// Confirmed with cluster-notebook 2026-12-19 (their #519, for #489): someone left a household here and SRP doesn't have
// that yet. WAITING until SRP takes it (then null) or says no: REFUSED, with srpProblem's codes. It clears by itself when
// they join another household or are put back. The contact is the one in SRP, null when it is the person themselves or
// the caller may not read them; individual is null when the caller may not read them.
export interface LeavingHousehold { individual: PersonName | null; status: 'WAITING' | 'REFUSED'; code: string | null; householdContact: PersonName | null }
export const LEAVING_SELECTION = `{ individual { ${PERSON_NAME_SELECTION} } status code householdContact { ${PERSON_NAME_SELECTION} } }`;
const HOUSEHOLD_MEMBER_SELECTION = `${PERSON_NAME_SELECTION} inSrp`;
export type WaitingPerson = { individualId: string; name: string; birthYear: number | null };

// Just enough of a person's household to pick a new contact before archiving them (owner's Q172). Confirmed with
// cluster-notebook 2026-12-08: PersonSummary.household is on personDetails.individual and AdminPerson.individual.
export interface ContactHousehold { id: string; contact: { id: string } | null; members: PersonName[] }
export const CONTACT_HOUSEHOLD_SELECTION = `household { id contact { id } members { ${PERSON_NAME_SELECTION} } }`;

export const HOUSEHOLD_FIELDS = `id size address srpState srpProblem srpWaitingReason srpWaitingPerson { individualId name birthYear } srpWaitingMatch { individualId name birthYear } contact { ${HOUSEHOLD_MEMBER_SELECTION} } members { ${HOUSEHOLD_MEMBER_SELECTION} }`;

export const NAMED_HOUSEHOLD_FIELDS = `${HOUSEHOLD_FIELDS} leaving ${LEAVING_SELECTION}`;

// A person's households are read together with the person; only id size contact members are used there.
export const HOUSEHOLD_PERSON_SELECTION = `${PERSON_SUMMARY_SELECTION} household { ${HOUSEHOLD_FIELDS} }`;
// The nucleus's named households. null when the nucleus isn't found.
export async function getNucleusHouseholds(nucleusName: string): Promise<Household[] | null> {
  const query = `
    query GetNucleusHouseholds($name: String!) {
      nucleus(name: $name) { namedHouseholds { ${NAMED_HOUSEHOLD_FIELDS} } }
    }
  `;
  const data = await request<{ nucleus: { namedHouseholds: Household[] } | null }>(query, { name: nucleusName });
  return data.nucleus?.namedHouseholds ?? null;
}

// Confirmed with cluster-notebook 2026-11-27: the Household these return has a null address (re-read namedHouseholds).
export async function createHousehold(contactId: string, memberIds: string[]): Promise<Household> {
  const mutation = `
    mutation CreateHousehold($contactId: String!, $memberIds: [String!]) {
      createHousehold(contactId: $contactId, memberIds: $memberIds) { ${HOUSEHOLD_FIELDS} }
    }`;
  const data = await request<{ createHousehold: Household }>(mutation, { contactId, memberIds });
  return data.createHousehold;
}

export async function addHouseholdMember(householdId: string, individualId: string, fromHouseholdId?: string): Promise<Household> {
  const mutation = `
    mutation AddHouseholdMember($householdId: String!, $individualId: String!, $fromHouseholdId: String) {
      addHouseholdMember(householdId: $householdId, individualId: $individualId, fromHouseholdId: $fromHouseholdId) { ${HOUSEHOLD_FIELDS} }
    }`;
  const variables: Record<string, string> = { householdId, individualId };
  if (fromHouseholdId !== undefined) variables.fromHouseholdId = fromHouseholdId;
  const data = await request<{ addHouseholdMember: Household }>(mutation, variables);
  return data.addHouseholdMember;
}

// Null when the household dissolved (it was left with no one else).
export async function removeHouseholdMember(householdId: string, individualId: string): Promise<Household | null> {
  const mutation = `
    mutation RemoveHouseholdMember($householdId: String!, $individualId: String!) {
      removeHouseholdMember(householdId: $householdId, individualId: $individualId) { ${HOUSEHOLD_FIELDS} }
    }`;
  const data = await request<{ removeHouseholdMember: Household | null }>(mutation, { householdId, individualId });
  return data.removeHouseholdMember;
}

export async function setHouseholdContact(householdId: string, individualId: string): Promise<Household> {
  const mutation = `
    mutation SetHouseholdContact($householdId: String!, $individualId: String!) {
      setHouseholdContact(householdId: $householdId, individualId: $individualId) { ${HOUSEHOLD_FIELDS} }
    }`;
  const data = await request<{ setHouseholdContact: Household }>(mutation, { householdId, individualId });
  return data.setHouseholdContact;
}

// Send our version of the household to SRP again (ours wins over a conflict).
export async function retryHouseholdSrp(householdId: string): Promise<Household> {
  const mutation = `
    mutation RetryHouseholdSrp($householdId: String!) {
      retryHouseholdSrp(householdId: $householdId) { ${HOUSEHOLD_FIELDS} }
    }`;
  const data = await request<{ retryHouseholdSrp: Household }>(mutation, { householdId });
  return data.retryHouseholdSrp;
}

// Drop the changes made here. People only in the app leave the family at once; the rest follow SRP on the next read.
// Returns null when nobody is left and the family dissolved.
export async function takeSrpHousehold(householdId: string): Promise<Household | null> {
  const mutation = `
    mutation TakeSrpHousehold($householdId: String!) {
      takeSrpHousehold(householdId: $householdId) { ${HOUSEHOLD_FIELDS} }
    }`;
  const data = await request<{ takeSrpHousehold: Household | null }>(mutation, { householdId });
  return data.takeSrpHousehold;
}

// Send someone's leaving to SRP again; ours wins over a conflict. SRP takes a household as a whole, so whatever else it
// refused for that household goes too. Same permission as taking them out. Null when nothing is waiting.
export async function retryLeftHouseholdSrp(individualId: string): Promise<LeavingHousehold | null> {
  const mutation = `
    mutation RetryLeftHouseholdSrp($individualId: String!) {
      retryLeftHouseholdSrp(individualId: $individualId) ${LEAVING_SELECTION}
    }`;
  return (await request<{ retryLeftHouseholdSrp: LeavingHousehold | null }>(mutation, { individualId })).retryLeftHouseholdSrp;
}
