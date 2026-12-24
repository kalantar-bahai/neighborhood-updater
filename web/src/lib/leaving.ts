import type { LeavingHousehold } from './clusterNotebook';
import { individualDisplayName } from '@kalantar-bahai/activity-ui';

// Someone taken out of a family here, until SRP has that (#489, cluster-notebook #519). Browser-safe: types only from
// clusterNotebook.

// Why SRP said no: srpProblem's codes, worded for the family left. "It" is that family.
const REASONS: Record<string, string> = {
  SRP_CONFLICT: 'It was changed in SRP since we last looked.',
  OTHER_HOUSEHOLD_CONTACT: 'Someone in it is the contact of another SRP household.',
  PLACE_MISMATCH: "Its members aren't all at the same place in SRP.",
  OUTSIDE_WRITABLE_SCOPE: "We aren't allowed to change it in SRP.",
  MEMBER_NOT_IN_SRP: "Someone in it isn't in SRP yet.",
  STATE_CHANGED: "Sending it didn't finish.",
  NOT_CONVERGED: "Sending it didn't finish.",
  OUTCOME_UNKNOWN: "SRP didn't answer. Check SRP before sending again.",
  BIRTHDATE_MISMATCH: 'SRP holds two different birthdates for someone in it.',
  BIRTHDATE_DISPLAY_MISSING: "SRP shows no birthdate for someone in it we don't have here.",
};
// What to do first, for those who may send it again.
const NEXT: Record<string, string> = {
  BIRTHDATE_MISMATCH: 'Check the birthdates and enter them again, then send again.',
  BIRTHDATE_DISPLAY_MISSING: 'Enter it in SRP, then send again.',
};

// `here`: shown on the family they left, with that family's own problem, so the same reason isn't given twice.
export function leavingText(l: LeavingHousehold, name: string, canAct: boolean, here?: { problem: string | null }): string {
  const family = here ? 'this family' : l.householdContact ? `${individualDisplayName(l.householdContact)}'s family` : 'their old family';
  if (l.status === 'WAITING') return `Leaving ${family}: on its way to SRP`;
  const code = l.code && l.code !== here?.problem ? l.code : '';
  const known = Object.hasOwn(REASONS, code);
  const head = `SRP did not take ${name} out of ${family}${code && !known ? ` (code ${code})` : ''}.`;
  return [head, known && REASONS[code], canAct && NEXT[code]].filter(Boolean).join(' ');
}

// Whose birthdate to check: SRP doesn't say, so the contact first (family changes are saved through them), then the one
// who left, then anyone else known to be in it.
type Who = { id: string; name: string };
export function birthdatePeople(l: LeavingHousehold, person: Who, others: Who[] = []): Who[] {
  if (l.code !== 'BIRTHDATE_MISMATCH') return [];
  const contact = l.householdContact && { id: l.householdContact.id, name: individualDisplayName(l.householdContact) };
  const all = [...(contact ? [contact] : []), person, ...others];
  return all.filter((p, i) => all.findIndex(q => q.id === p.id) === i);
}
