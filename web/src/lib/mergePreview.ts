import type { MergeActivity, MergeActivityEntry, MergeActivityOutcome, MergeHousehold, MergeLocalData } from './clusterNotebook';

// What the merge preview (Q134, /admin/merge) shows, in plain words. Browser-safe: types only from the client.

const FIELD_LABELS: Record<string, string> = {
  firstName: 'First name', familyName: 'Family name', sex: 'Sex', birthdate: 'Birthdate', address: 'Address',
  phones: 'Phones', emails: 'Emails', devotionalHost: 'Devotional host',
};
export const fieldLabel = (field: string) => FIELD_LABELS[field] ?? field;

const ENUM_TEXT: Record<string, Record<string, string>> = {
  sex: { FEMALE: 'Female', MALE: 'Male' },
  devotionalHost: { HOST: 'Host', CO_HOST: 'Co-host' },
};

// A value as personDetails holds it. Not recorded (null, '' or an empty list) is a dash: never a made-up value.
export function mergeValueText(field: string, value: unknown): string {
  if (value == null || value === '' || (Array.isArray(value) && value.length === 0)) return '—';
  if (Array.isArray(value)) return value.map(String).join('\n');
  if (field === 'birthdate' && typeof value === 'object') {
    const { date, estimated } = value as { date?: string | null; estimated?: boolean | null };
    if (!date) return '—';
    return estimated ? `about ${date.slice(0, 4)} (estimated)` : date;
  }
  const s = String(value);
  return ENUM_TEXT[field]?.[s] ?? s;
}

// The activity's title ("Book 1, Westbrook" names its current item) for its own roster; for a study item, that item
// and the locality ("Book 2, Westbrook"), since the title may name a different item.
export function entryName(activity: MergeActivity, studyItemTitle: string | null): string {
  return studyItemTitle ? `${studyItemTitle}, ${activity.localityName ?? activity.placeName}` : activity.title;
}

// "Book 2, Westbrook — co-facilitator, completed". studyItemTitle is null for the activity's own roster.
export function activityEntryText(e: MergeActivityEntry): string {
  const name = entryName(e.activity, e.studyItemTitle);
  const role = e.role === 'FACILITATOR' ? (e.coFacilitator ? 'co-facilitator' : 'facilitator') : e.role === 'PARTICIPANT' ? 'participant' : null;
  const parts = [role, e.completed ? 'completed' : null].filter(Boolean);
  return parts.length ? `${name} — ${parts.join(', ')}` : name;
}

const OUTCOMES: Record<MergeActivityOutcome, string> = {
  MOVE: 'Moves to the person kept',
  KEEPER_ALREADY_THERE: 'The person kept is already there; this entry is removed',
  BY_HAND: 'Fix by hand in SRP',
};
export const outcomeText = (o: MergeActivityOutcome) => OUTCOMES[o] ?? o;

const HOUSEHOLD: Record<MergeHousehold['outcome'], string> = {
  NONE: 'The person removed is in no household.',
  REMOVE_LEAVES: 'The person removed leaves their household.',
  REMOVE_HOUSEHOLD_ENDS: 'The person removed leaves their household, which then ends.',
  SAME_HOUSEHOLD: 'Both are in the same household; the person kept stays in it.',
};
// cluster-notebook's message when it gives one; the person kept always keeps their own household.
export const householdText = (h: MergeHousehold) => h.message?.trim() || HOUSEHOLD[h.outcome] || h.outcome;

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

// What moves to the person kept, one line per kind there is.
export function localDataLines(d: MergeLocalData): string[] {
  const lines: string[] = [];
  if (d.roles) lines.push(count(d.roles, 'role', 'roles'));
  if (d.hides) lines.push(count(d.hides, 'hide', 'hides'));
  if (d.cautions) lines.push(count(d.cautions, 'caution', 'cautions'));
  if (d.contacts) lines.push(count(d.contacts, 'contact', 'contacts'));
  if (d.linkedContacts) lines.push(count(d.linkedContacts, "link as someone's contact", "links as someone's contact"));
  if (d.items) {
    const both = d.itemsBothHave ? ` (${d.itemsBothHave} both have: the value of the person kept stays)` : '';
    lines.push(count(d.items, 'item', 'items') + both);
  }
  if (d.spaceRecords) lines.push(count(d.spaceRecords, 'participation record', 'participation records'));
  if (d.login) lines.push('Their login');
  return lines.length ? lines : ['Nothing else moves.'];
}
