import type { AdminPersonSend, PersonSummary, SrpPersonSend, SrpSendPerson, SrpSendPersonStatus } from './clusterNotebook';
import type { SrpNeed } from './addPerson';
import { individualDisplayName } from './personName';

// Admin → People not in SRP, "Add to SRP" (owner 2026-12-14; cluster-notebook #478): what the tap shows next, from
// one person's read (adminPerson): a request still open, a possible duplicate (stop), details to fill in (whose and
// which), other reasons, or ready to send everyone who goes together.
export type SendStep =
  | { kind: 'state'; send: SrpPersonSend }
  | { kind: 'done'; send: SrpPersonSend | null }
  | { kind: 'duplicate'; who: PersonSummary; inSrp: PersonSummary[] }
  | { kind: 'fix'; fixes: { person: PersonSummary; needs: SrpNeed[]; words: string }[]; others: string[] }
  | { kind: 'blocked'; reasons: string[] }
  | { kind: 'ready'; people: PersonSummary[]; before: SrpPersonSend | null };

// A blocker the details editor can fix, and the field it marks. A household's place and address are the contact's.
const NEEDS: Record<string, SrpNeed> = {
  MISSING_FIRST_NAME: 'firstName', MISSING_SEX: 'sex', MISSING_BIRTHDATE: 'age',
  MISSING_LOCALITY: 'neighborhood', CONTACT_HAS_NO_ADDRESS: 'address',
};
const NEED_WORDS: Record<SrpNeed, string> = {
  firstName: 'first name', familyName: 'family name', sex: 'female or male', age: 'birthdate or age', neighborhood: 'neighborhood', address: 'address',
};
const OPEN = ['WAITING', 'SENDING', 'OUTCOME_UNKNOWN'];

export function sendStep(p: AdminPersonSend): SendStep {
  if (p.srpSend && OPEN.includes(p.srpSend.status)) return { kind: 'state', send: p.srpSend };
  if (p.srpSendPeople.length === 0) return { kind: 'done', send: p.srpSend };
  const dup = p.srpSendBlockers.find(b => b.code === 'POSSIBLE_DUPLICATE');
  if (dup) return { kind: 'duplicate', who: dup.person, inSrp: dup.people };
  const fixes: { person: PersonSummary; needs: SrpNeed[] }[] = [];
  const others: string[] = [];
  for (const b of p.srpSendBlockers) {
    const need = NEEDS[b.code];
    if (!need) { others.push(b.message); continue; }
    // MISSING_LOCALITY and CONTACT_HAS_NO_ADDRESS name the contact when it's the household's place or address.
    const whom = (b.code === 'MISSING_LOCALITY' || b.code === 'CONTACT_HAS_NO_ADDRESS') && b.people[0] ? b.people[0] : b.person;
    let fix = fixes.find(f => f.person.id === whom.id);
    if (!fix) { fix = { person: whom, needs: [] }; fixes.push(fix); }
    if (!fix.needs.includes(need)) fix.needs.push(need);
  }
  if (fixes.length > 0) return { kind: 'fix', fixes: fixes.map(f => ({ ...f, words: f.needs.map(n => NEED_WORDS[n]).join(', ') })), others };
  if (others.length > 0) return { kind: 'blocked', reasons: others };
  const before = p.srpSend && (p.srpSend.status === 'STOPPED' || p.srpSend.status === 'CANCELLED') ? p.srpSend : null;
  return { kind: 'ready', people: p.srpSendPeople, before };
}

const names = (people: PersonSummary[]) => {
  const n = people.map(individualDisplayName);
  return n.length < 2 ? n.join('') : `${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}`;
};
export const confirmSend = (people: PersonSummary[]) => `Add ${names(people)} to SRP?`;
// Anyone going without a family name (allowed, owner 2026-12-14): the confirm says so, so it's a choice, not a slip.
export const noFamilyName = (people: PersonSummary[]) => people.some(p => !p.familyName?.trim());

const STATUS_WORDS: Record<SrpSendPersonStatus, string> = {
  WAITING: 'waiting', SENDING: 'being sent', CREATED: 'in SRP', REFUSED: 'refused', NOT_SENT: 'not sent',
  OUTCOME_UNKNOWN: 'not known yet', NOT_CREATED: 'not in SRP', CANCELLED: 'cancelled',
};
// SRP's own reason in a refusal: srp-client wraps it as "write failed for id=…: <reason> (code=…)". Only that exact
// shape is unwrapped; anything else gives null, and the line says only that SRP refused (coordinator 2026-12-17).
const WRAPPED = /^write failed for id=[^:]*:\s*([\s\S]+?)\s*\(code=[^)]*\)\s*$/;
export function srpReason(message: string | null): string | null {
  const m = message ? WRAPPED.exec(message) : null;
  return m?.[1].trim() || null;
}

// One line per person in the request: who, and where they are (with SRP's or the app's reason, if any). raw: a
// refusal's whole text, for the opened person's SRP section.
// An unknown outcome is in our words only: the server's message for it names an error type.
export function sendLines(send: SrpPersonSend): { text: string; raw: string | null }[] {
  return send.people.map(x => {
    const who = individualDisplayName(x.individual);
    if (x.status === 'REFUSED') {
      const reason = srpReason(x.message);
      return { text: `${who}: SRP refused this.${reason ? ` ${reason}` : ''}`, raw: x.message || null };
    }
    return { text: `${who}: ${STATUS_WORDS[x.status] ?? x.status}${x.message && x.status !== 'OUTCOME_UNKNOWN' ? ` · ${x.message}` : ''}`, raw: null };
  });
}
export const canCancel = (send: SrpPersonSend) => send.status === 'WAITING';
// An Administrator says they were not created, after looking in SRP.
export const needsSettle = (x: SrpSendPerson) => x.status === 'OUTCOME_UNKNOWN' && !x.lookupsLeft;

// A send, cancel or settle refused: our words where they help; anything else keeps cluster-notebook's message.
export const SEND_REFUSALS: Partial<Record<string, string>> = {
  NOT_YET_AVAILABLE: 'Not yet: only one family can be sent until the first has been checked in SRP.',
  ALREADY_IN_SRP: 'Already in SRP.',
  ALREADY_ASKED: 'Already on its way to SRP.',
  PERSON_ARCHIVED: 'This person is archived.',
  MERGE_OPEN: 'A merge for this person is still open.',
  ARCHIVE_OPEN: 'An archive for this household is still open.',
  NOT_WAITING: 'It is already being sent, so it can no longer be cancelled.',
  NOT_UNKNOWN: 'That is already settled.',
};

// Settling an unknown outcome could lead to a duplicate in SRP: say what to do first, then ask once more.
export const settleWords = (who: PersonSummary) => ({
  hint: `SRP didn't answer clearly. Look for ${individualDisplayName(who)} in SRP.`,
  ask: 'Not in SRP? They can then be sent again.',
});

// When to read the request again: every few seconds while it waits or is being sent, every 30 s while SRP's search may
// still find someone whose outcome is unknown (coordinator 2026-12-17), otherwise never (null).
export function readAgainIn(send: SrpPersonSend | null): number | null {
  if (!send) return null;
  if (send.status === 'WAITING' || send.status === 'SENDING') return 3000;
  return send.people.some(x => x.status === 'OUTCOME_UNKNOWN' && x.lookupsLeft) ? 30_000 : null;
}

// The line above the list once someone was created (they leave the list, so nothing else would say it worked), and
// what SRP shows differently for each, so it can be checked against SRP.
// mismatchedFields carries srp-client's own names (coordinator, review of #454).
const FIELD_WORDS: Record<string, string> = {
  first_names: 'first name', family_name: 'family name', sex: 'sex', birthdate: 'birthdate', is_estimated_birthdate: 'birthdate',
  locality: 'locality', focus_neighbourhood: 'neighborhood', address: 'address', telephones: 'phone', emails: 'email',
  devotional_host: 'devotional host',
};
export function addedNote(send: SrpPersonSend): { text: string; mismatches: { person: PersonSummary; text: string }[] } | null {
  const made = send.people.filter(x => x.status === 'CREATED');
  if (made.length === 0) return null;
  return {
    text: `Added ${names(made.map(x => x.individual))} to SRP.`,
    mismatches: made.filter(x => x.mismatchedFields.length > 0)
      .map(x => ({ person: x.individual, text: `SRP shows a different: ${[...new Set(x.mismatchedFields.map(f => FIELD_WORDS[f] ?? f))].join(', ')}` })),
  };
}
