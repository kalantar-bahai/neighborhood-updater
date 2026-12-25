import { FROM_SRP_DOT, type SrpDotInfo } from './srp';
import { fieldSyncNote, type FieldNote } from '@kalantar-bahai/activity-ui';

// How a locality's contact email or phone stands with SRP (#524; cluster-notebook #556), in a person's details' words.
// Null: nothing to report. Unlike a person's detail, a value SRP refuses is kept here.
export type ContactSync = { status: 'ON_ITS_WAY' | 'CONFLICT' | 'REFUSED' | 'NOT_SENT' | 'FAILED'; code: string | null; requestedAt: string | null };

// Confirmed with cluster-notebook 2026-12-20 (their #556). Any other code, SRP's own (SRP_<code>) included, is a plain refusal.
const CANT_CHANGE = "SRP doesn't let us change this locality";
const REFUSALS: Record<string, string> = {
  CUSTOM_FIELDS: "SRP's record of this locality has extra fields that saving could lose",
  LATIN_NAME: "SRP's record of this locality has a Latin name that saving could lose",
  NO_ELECTORAL_UNIT: "SRP's record of this locality has no electoral unit, so we can't save it safely",
  COMMENTS_LAYOUT: "SRP's comment needs tidying in SRP before this can be sent",
  NOT_IN_SRP_RECORDS: 'SRP has no locality of this name, or more than one',
  OUTSIDE_WRITABLE_SCOPE: CANT_CHANGE, SRP_O044: CANT_CHANGE,
};

// ours: whether the value shown is ours, not SRP's.
export function contactSyncNote(sync: ContactSync | null | undefined, { value, ours }: { value: string | null; ours: boolean }): FieldNote | null {
  if (!sync) return null;
  if (sync.status === 'NOT_SENT') return { tone: 'plain', text: sync.code === 'OUTSIDE_WRITABLE_SCOPE' ? `Here only: ${CANT_CHANGE}` : 'Here only, not sent to SRP' };
  if (sync.code === 'SAVE_CHANGED_OTHER_FIELDS') return { tone: 'error', text: 'SRP took this, but something else on the locality changed too. Someone needs to check it in SRP.' };
  const note = fieldSyncNote({ status: sync.status, code: sync.code }, value, REFUSALS);
  return note && sync.status === 'REFUSED' && ours ? { ...note, text: `${note.text}. It stays here only.` } : note;
}

// The dot beside a contact's label (#532), SrpBadge's colours: green SRP's, yellow on its way, red here only or not taken.
// The words are behind it. Nothing for an empty field with nothing to report.
export function contactDot(sync: ContactSync | null | undefined, { value, fromSrp }: { value: string | null; fromSrp: boolean }): SrpDotInfo | null {
  if (sync?.status === 'ON_ITS_WAY') return { color: 'amber', label: 'On its way to SRP' };
  const note = contactSyncNote(sync, { value, ours: !!value && !fromSrp });
  if (note) return { color: 'red', label: note.text };
  return value && fromSrp ? FROM_SRP_DOT : null;
}

// Whether to read the page's contact again until it changes.
export function contactWaiting(p: { contactEmailSync?: ContactSync | null; contactPhoneSync?: ContactSync | null }): boolean {
  return p.contactEmailSync?.status === 'ON_ITS_WAY' || p.contactPhoneSync?.status === 'ON_ITS_WAY';
}

// Entering the same value again is worth sending: ours may not have reached SRP, and nothing tries again by itself. Not where
// it would stay unsent, nor where SRP has it.
export function sendsAgain(sync: ContactSync | null | undefined, ours: boolean): boolean {
  if (sync?.code === 'SAVE_CHANGED_OTHER_FIELDS' || (sync?.status === 'NOT_SENT' && sync.code)) return false;
  return ours && !!sync && ['NOT_SENT', 'REFUSED', 'FAILED'].includes(sync.status);
}
