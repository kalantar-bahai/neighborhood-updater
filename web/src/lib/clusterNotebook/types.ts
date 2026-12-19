
export interface Individual {
  id: string;
  firstName: string | null;
  familyName: string | null;
  middleNames: string | null;
  nickname: string | null;
  // Confirmed with cluster-notebook 2026-12-12 (their #427): as PersonSummary.inSrp.
  inSrp: boolean;
  sex: string | null;
  phone: string | null;
  email: string | null;
  ageCategory: string | null;
}

export const INDIVIDUAL_SELECTION = 'id firstName familyName middleNames nickname sex phone email ageCategory inSrp';

// The name fields only. Confirmed with cluster-notebook 2026-11-18: individuals() returns PersonSummary,
// which has no sex, phone, email or ageCategory. These fields are valid on both Individual and PersonSummary.
export type PersonName = Pick<Individual, 'id' | 'firstName' | 'familyName' | 'middleNames' | 'nickname'>;
export const PERSON_NAME_SELECTION = 'id firstName familyName middleNames nickname';

// Confirmed with cluster-notebook directly, 2026-10-08.
export type PlaceType = 'CLUSTER' | 'LOCALITY' | 'SETTING';

// Confirmed with cluster-notebook 2026-11-18 (People card, phase 1): a person's place is a Cluster,
// Locality or Setting. `locality` is set only for a SETTING; `cluster` is null for a CLUSTER.
// Phase 2 (2026-11-19): `id` identifies the place for moves (never move by name: names repeat, #41).
// `localityId` is the containing Locality's id for a SETTING, else null. `homeNucleus` is the name of
// the home nucleus whose FN this Setting is, else null (shown to anyone who sees the place).
export interface PlaceSummary {
  id: string; name: string; type: PlaceType; locality: string | null; cluster: string | null;
  localityId: string | null; homeNucleus: string | null;
}
// Confirmed with cluster-notebook 2026-11-19: the person's latest place change, or null if none.
// Key off `code`, never the raw `error` text (#43).
export interface PlaceSync {
  status: 'pending' | 'in_flight' | 'synced' | 'refused' | 'failed' | 'not_in_srp';
  code: string | null;
  // Confirmed with cluster-notebook 2026-12-19 (their #515): with BIRTHDATE_MISMATCH, whose birthdate to enter again (in
  // a household its contact, so perhaps not the person moved); null otherwise, or if the caller may not read them.
  birthdatePerson?: PersonName | null;
}
// Confirmed with cluster-notebook 2026-11-19 (PR #45): inSrp is true if SRP has given us this person, false if
// they exist only here (Add person never creates anyone in SRP). False doesn't prove SRP lacks them: someone
// typed in here may duplicate a person SRP holds.
export interface PersonSummary extends PersonName { place: PlaceSummary | null; placeSync: PlaceSync | null; inSrp: boolean }

export const PLACE_SELECTION = 'id name type locality cluster localityId homeNucleus';

export const PERSON_SUMMARY_SELECTION = `${PERSON_NAME_SELECTION} inSrp place { ${PLACE_SELECTION} } placeSync { status code birthdatePerson { ${PERSON_NAME_SELECTION} } }`;
