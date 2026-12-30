import { describe, expect, test } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { ActivityCards } from './ActivityView';
import ActivityUiRoot from './ActivityUi';
import { shownActivity } from '@kalantar-bahai/activity-ui';
import type { Activity, RosterPerson } from '@/lib/clusterNotebook';

const person = (firstName: string, extra: Partial<RosterPerson> = {}): RosterPerson => ({
  individualId: `id-${firstName}`, firstName, familyName: 'Example', coFacilitator: null, completed: null, current: true, inSrp: true, possibleMatch: false, canRemove: true, ...extra,
});
const roster = (people: RosterPerson[]) => ({ people, others: 0, outsideRegion: 0, total: people.length });
const activity = (participants: RosterPerson[]): Activity => ({
  id: 'a1', activityType: 'cc', title: 'Grade 1, Maple', startDate: null, endDate: null, completed: false, nucleusId: null, placeName: 'Maple',
  localityName: null, rostersReadAt: null, linkedHere: true, commentTags: [], comments: null, srpParticipants: null,
  facilitators: roster([]), participants: roster(participants), currentStudyItem: null, completedStudyItems: [], pendingChanges: [],
  changeKinds: [], canAddPeopleNotInSrp: true, canDelete: false, deleteImpact: null,
});

// #568 (coordinator 2026-12-24): someone kept here only has the red dot; a possible match also the grey tag.
describe('activity roster markers (#568)', () => {
  test('someone kept here only: the red dot, no tag', () => {
    const html = renderToStaticMarkup(<ActivityUiRoot><ActivityCards activity={activity([person('Rowan', { inSrp: false })])} /></ActivityUiRoot>);
    expect(html).toContain('Not linked to SRP');
    expect(html).not.toContain('Possible match');
  });
  test('a possible match: the red dot and the tag', () => {
    const html = renderToStaticMarkup(<ActivityUiRoot><ActivityCards activity={activity([person('Ivy', { inSrp: false, possibleMatch: true })])} /></ActivityUiRoot>);
    expect(html).toContain('Not linked to SRP');
    expect(html).toContain('>Possible match<');
  });
  test('someone in SRP: neither', () => {
    const html = renderToStaticMarkup(<ActivityUiRoot><ActivityCards activity={activity([person('Sage')])} /></ActivityUiRoot>);
    expect(html).not.toContain('Not linked to SRP');
    expect(html).not.toContain('Possible match');
  });
});

// #572 (owner, Q279): the facilitators' card and their "−" say the type's word (a study circle has no "−" since #651).
describe('facilitator words by type (#572)', () => {
  const withFacilitator = (activityType: Activity['activityType']): Activity => ({ ...activity([]), activityType, facilitators: roster([person('Ada')]) });
  const html = (a: Activity) => renderToStaticMarkup(<ActivityUiRoot><ActivityCards activity={a} onRemove={() => () => {}} /></ActivityUiRoot>);
  test('a study circle has tutors', () => {
    expect(html(withFacilitator('sc'))).toContain('>Tutors<');
    expect(html(withFacilitator('sc'))).not.toContain('aria-label="Remove');
  });
  test("a children's class has teachers, a junior youth group animators", () => {
    expect(html(withFacilitator('cc'))).toContain('>Teachers<');
    expect(html(withFacilitator('jyg'))).toContain('>Animators<');
    expect(html(withFacilitator('jyg'))).toContain('(no longer animating)');
  });
});

// #635 (owner 2026-12-29): someone just added has a "−" while their add waits, until it is sent (a class or group; a
// study circle's untick cancels it, #651).
describe('a waiting add has a "−" until it is sent (#635)', () => {
  const waiting = (activityType: Activity['activityType'], status: 'PENDING' | 'SENDING'): Activity => shownActivity({
    ...activity([]), activityType,
    pendingChanges: [{
      id: 'c1', activityId: 'a1', kind: 'ADD_PERSON', summary: '', status, code: null, message: null, requestedAt: '2026-12-29T10:00:00Z',
      people: [{ individualId: 'z', name: 'Zed Newcomer', role: 'PARTICIPANT', completed: null, continues: null, addedBefore: null }],
      endDate: null, item: null, next: null, startDate: null, activityType: null, nucleusId: null,
    }],
  });
  const html = (a: Activity) => renderToStaticMarkup(<ActivityUiRoot><ActivityCards activity={a} onRemove={() => () => {}} /></ActivityUiRoot>);
  test.each(['cc', 'jyg'] as const)('%s: PENDING shows it, SENDING does not', code => {
    expect(html(waiting(code, 'PENDING'))).toMatch(/aria-label="Remove Zed Newcomer[^"]*"/);
    expect(html(waiting(code, 'SENDING'))).toContain('Zed Newcomer');
    expect(html(waiting(code, 'SENDING'))).not.toMatch(/aria-label="Remove Zed Newcomer/);
  });
});

// #651 (owner 2026-12-30, activity-ui #77): a study circle's roster is one list per section, each person with a
// checkbox and a bin where cluster-notebook allows; no "−" and no Completed card.
describe('a study circle: one roster with a checkbox and a bin (#651)', () => {
  const KINDS: Activity['changeKinds'] = ['ADD_PERSON', 'REMOVE_PERSON', 'CORRECT', 'ENDED_ADD', 'ENDED_REMOVE', 'ENDED_CURRENT'];
  const bookItem = (over: Partial<Activity['completedStudyItems'][number]> = {}) => ({
    name: 'Book 1', shortName: 'B1', title: 'Reflections on the Life of the Spirit', startDate: '2026-09-12', endDate: null, completed: false, completedCount: 0,
    facilitators: roster([person('Ada')]), participants: roster([person('Cara'), person('Dev', { current: false })]), ...over,
  });
  const open: Activity = { ...activity([person('Cara')]), activityType: 'sc', startDate: '2026-09-12', facilitators: roster([person('Ada')]),
    currentStudyItem: bookItem(), changeKinds: KINDS };
  const done = bookItem({ endDate: '2026-11-12', completed: true, completedCount: 1, participants: roster([person('Cara', { completed: true }), person('Dev', { completed: false })]) });
  const finished: Activity = { ...open, completed: true, endDate: '2026-11-12', currentStudyItem: null, completedStudyItems: [done],
    facilitators: roster([person('Ada', { canMarkCurrent: true })]), participants: roster([person('Cara'), person('Dev')]) };
  const html = (a: Activity, onRow?: () => void) => renderToStaticMarkup(<ActivityUiRoot><ActivityCards activity={a} onRow={onRow} /></ActivityUiRoot>);

  test('open: a Current box each, from the current book; who stopped stays, greyed; no − and no bin', () => {
    const out = html(open, () => {});
    expect(out).toMatch(/aria-label="Cara Example current"[^>]*checked=""/);
    expect(out).toContain('aria-label="Dev Example current"');
    expect(out).not.toMatch(/aria-label="Dev Example current"[^>]*checked=""/);
    expect(out).toContain('aria-label="Ada Example current"');
    expect(out).toMatch(/data-unticked="true"[\s\S]*Dev Example/);
    expect(out).not.toContain('aria-label="Remove');
    expect(out).not.toContain('aria-label="Delete');
  });
  test("finished: Completed from the book's marks, a bin each, no Completed card or Correct", () => {
    const out = html(finished, () => {});
    expect(out).toMatch(/aria-label="Cara Example completed"[^>]*checked=""/);
    expect(out).not.toMatch(/aria-label="Dev Example completed"[^>]*checked=""/);
    expect(out).toMatch(/aria-label="Ada Example completed"[^>]*checked=""/);
    expect(out).toContain('aria-label="Delete Cara Example"');
    expect(out).toContain('aria-label="Delete Ada Example"');
    expect(out).not.toContain('Completed (1)');
    expect(out).not.toContain('>Correct</button>');
  });
  // activity-ui #81: a box that can't be changed is shown disabled, with the state, in the same place.
  test('read only (no onRow): the list and greying, boxes disabled, no bins', () => {
    const out = html(open);
    expect(out).toContain('Dev Example');
    expect(out).toContain('data-unticked="true"');
    expect(out).toMatch(/aria-label="Cara Example current"[^>]*disabled=""/);
    expect(out).not.toMatch(/type="checkbox"(?![^>]*disabled="")[^>]*>/);
    expect(out).not.toContain('aria-label="Delete');
    const ended = html(finished);
    expect(ended).toMatch(/aria-label="Cara Example completed"[^>]*disabled=""[^>]*checked=""/);
  });
  test("a participant whose add still waits: the bin (it cancels), but no Completed box yet", () => {
    const waiting: Activity = shownActivity({ ...finished, pendingChanges: [{
      id: 'c9', activityId: 'a1', kind: 'ENDED_ADD', summary: '', status: 'PENDING', code: null, message: null, requestedAt: '2026-12-30T10:00:00Z',
      people: [{ individualId: 'z', name: 'Zed Newcomer', role: 'PARTICIPANT', completed: null, continues: null, addedBefore: null }],
      endDate: null, item: null, next: null, startDate: null, activityType: null, nucleusId: null,
    }] });
    const out = html(waiting, () => {});
    expect(out).toContain('aria-label="Delete Zed Newcomer"');
    expect(out).not.toContain('aria-label="Zed Newcomer completed"');
  });
  test('a class keeps its rows and Completed card until the owner decides (tutor Q69)', () => {
    const cls: Activity = { ...finished, activityType: 'cc', participants: roster([person('Cara', { canRemove: true })]) };
    expect(html(cls, () => {})).toContain('Completed (1)');
    expect(html(cls, () => {})).not.toContain('aria-label="Delete');
  });
});

// #651: the top line is activity-ui's, the start and the state.
describe('the top line (#651)', () => {
  const html = (a: Activity) => renderToStaticMarkup(<ActivityUiRoot><ActivityCards activity={a} /></ActivityUiRoot>);
  test('open, finished, suspended', () => {
    expect(html({ ...activity([]), startDate: '2026-09-12' })).toContain('Started Sep 12, 2026');
    expect(html({ ...activity([]), startDate: '2026-09-12', completed: true, endDate: '2026-11-12' })).toContain('Sep 12, 2026 – ✓ Completed Nov 12, 2026');
    expect(html({ ...activity([]), startDate: '2026-09-12', completed: true, endDate: '2026-11-12', suspended: true })).toContain('Sep 12, 2026 – Suspended Nov 12, 2026');
  });
  test("as precisely as SRP holds the dates (#655)", () => {
    expect(html({ ...activity([]), startDate: '2026-09-01', startDatePrecision: 'MONTH' })).toContain('Started Sep 2026');
    expect(html({ ...activity([]), startDate: '2026-09-12', completed: true, endDate: '2026-01-01', endDatePrecision: 'YEAR' })).toContain('Sep 12, 2026 – ✓ Completed 2026');
  });
  test("a class's completed grade passes its precision to its dates (#655; the card starts closed)", async () => {
    const { readFileSync } = await import('node:fs');
    const src = readFileSync(new URL('./ActivityView.tsx', import.meta.url), 'utf8');
    expect(src).toContain('dateRange(item.startDate, item.endDate, item.startDatePrecision, item.endDatePrecision)');
  });
});

// #637: the activity page ends with activity-ui's DeleteZone when deleteOffered, with the shared words and count.
describe('delete an activity (#637)', () => {
  test('the page draws DeleteZone with the shared words, its count, and goes back after', async () => {
    const { readFileSync } = await import('node:fs');
    const src = readFileSync(new URL('./ActivityView.tsx', import.meta.url), 'utf8');
    expect(src).toMatch(/\{deleteOffered\(activity\) && \(\s*<DeleteZone name=\{activity\.title\} notice=\{activityDeleteNotice\(activity\.activityType\)\} buttonLabel=\{activityDeleteLabel\(activity\.activityType\)\}\s*count=\{deleteZoneCount\(activity\.deleteImpact\)\}/);
    expect(src).toMatch(/if \(!r\.ok\) \{ setDeleteError\(r\.error\); return; \}\n\s*onBack\(\);/);
  });
});

// #647 (cluster-notebook #767): a finished activity's roster, its Current ticks and its dates.
describe('a finished activity (#647)', () => {
  const ended: Activity = {
    ...activity([person('Cara', { canRemove: false }), person('Rowan', { canRemove: false, inSrp: false })]), completed: true, startDate: '2025-09-07', endDate: '2026-05-30',
    facilitators: roster([person('Ada', { canRemove: false, canMarkCurrent: true, current: false })]),
  };
  const html = (props: Partial<React.ComponentProps<typeof ActivityCards>> = {}) =>
    renderToStaticMarkup(<ActivityUiRoot><ActivityCards activity={ended} {...props} /></ActivityUiRoot>);
  test('the "−" for whoever is in SRP, behind the one-line confirm', () => {
    const out = html({ onRemove: () => () => {}, onCurrent: () => () => {} });
    expect(out).toContain('aria-label="Remove Cara Example (no longer attending)"');
    expect(out).not.toContain('Remove Rowan Example');
    expect(out).toContain('aria-label="Ada Example current"');
    expect(html()).not.toContain('Remove Cara');
    expect(html()).not.toContain('current"');
  });
  test('"Edit dates" by its dates, 44px, only when offered', () => {
    expect(html({ onDates: () => {} })).toMatch(/Sep 7, 2025 – ✓ Completed May 30, 2026[\s\S]*<button[^>]*min-height:44px[^>]*>Edit dates<\/button>/);
    expect(html()).not.toContain('Edit dates');
  });
});

describe('the page wires the finished-activity screens (#647)', () => {
  test('EndedAddFlow, ActivityDatesFlow, the confirm, and Correct with its parts', async () => {
    const { readFileSync } = await import('node:fs');
    const src = readFileSync(new URL('./ActivityView.tsx', import.meta.url), 'utf8');
    expect(src).toContain('<EndedAddFlow');
    expect(src).toContain('<ActivityDatesFlow');
    expect(src).toContain("confirmRemove: finished ? endedConfirm(activity, role) : undefined");
    expect(src).toContain('endedRemoveChange(activity, individualId, role)');
    expect(src).toMatch(/<CorrectFlow [^>]*edits=\{edits\.item \?\? undefined\}/);
  });
});
