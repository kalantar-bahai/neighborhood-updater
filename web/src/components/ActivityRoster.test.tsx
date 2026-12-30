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

// #572 (owner, Q279): the facilitators' card says the type's word; no "−" on any type since Q69.
describe('facilitator words by type (#572)', () => {
  const withFacilitator = (activityType: Activity['activityType']): Activity => ({ ...activity([]), activityType, facilitators: roster([person('Ada')]) });
  const html = (a: Activity) => renderToStaticMarkup(<ActivityUiRoot><ActivityCards activity={a} onRow={() => {}} /></ActivityUiRoot>);
  test('a study circle has tutors', () => {
    expect(html(withFacilitator('sc'))).toContain('>Tutors<');
    expect(html(withFacilitator('sc'))).not.toContain('aria-label="Remove');
  });
  test("a children's class has teachers, a junior youth group animators", () => {
    expect(html(withFacilitator('cc'))).toContain('>Teachers<');
    expect(html(withFacilitator('jyg'))).toContain('>Animators<');
    expect(html(withFacilitator('jyg'))).not.toContain('aria-label="Remove');
  });
});

// Q69 (owner, all A): an open class or group has the circle's rows; unticking a waiting add cancels it (#635, #651).
describe('a class or group, open (Q69): the same rows as a circle', () => {
  const kids = roster([person('Cara'), person('Dev', { current: false })]);
  const open = (over: Partial<Activity> = {}): Activity => ({ ...activity([person('Cara')]), changeKinds: ['ADD_PERSON', 'REMOVE_PERSON'],
    facilitators: roster([person('Ada')]),
    currentStudyItem: { name: 'Grade 1', shortName: null, title: null, startDate: '2026-09-12', endDate: null, completed: false, completedCount: 0, facilitators: roster([person('Ada')]), participants: kids },
    ...over });
  const html = (a: Activity, onRow?: () => void) => renderToStaticMarkup(<ActivityUiRoot><ActivityCards activity={a} onRow={onRow} /></ActivityUiRoot>);
  test.each(['cc', 'jyg'] as const)('%s: a Current box each, who stopped greyed, no −', code => {
    const out = html(open({ activityType: code }), () => {});
    expect(out).toMatch(/aria-label="Cara Example current"[^>]*checked=""/);
    expect(out).toMatch(/data-unticked="true"[\s\S]*Dev Example/);
    expect(out).not.toContain('aria-label="Remove');
  });
  test('the bin only with DELETE_PERSON and canDelete (cluster-notebook #783)', () => {
    expect(html(open(), () => {})).not.toContain('aria-label="Delete');
    const withBin = open({ changeKinds: ['ADD_PERSON', 'REMOVE_PERSON', 'DELETE_PERSON'],
      currentStudyItem: { ...open().currentStudyItem!, participants: roster([person('Cara', { canDelete: true }), person('Dev', { current: false })]) } });
    const out = html(withBin, () => {});
    expect(out).toContain('aria-label="Delete Cara Example"');
    expect(out).not.toContain('aria-label="Delete Dev Example"');
  });
  test('a waiting DELETE_PERSON: the person is gone from the rows', () => {
    const waiting = shownActivity(open({ pendingChanges: [{
      id: 'c1', activityId: 'a1', kind: 'DELETE_PERSON', summary: '', status: 'PENDING', code: null, message: null, requestedAt: '2026-12-30T10:00:00Z',
      people: [{ individualId: 'id-Cara', name: 'Cara Example', role: 'PARTICIPANT', completed: null, continues: null, addedBefore: null }],
      endDate: null, item: null, next: null, startDate: null, activityType: null, nucleusId: null,
    }] }));
    expect(html(waiting, () => {})).not.toContain('Cara Example');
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
  test("a class's completed grade passes its precision to its dates (#655)", async () => {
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

// #660 (activity-ui #86): an open class's or group's earlier grades are the same sections, after its rows and actions.
describe("an open class's earlier grades: sections, no Completed card or Correct (#660)", () => {
  const done = { name: 'Grade 1', shortName: null, title: null, startDate: '2024-09-07', endDate: '2025-06-01', completed: true, completedCount: 1,
    facilitators: roster([person('Ada')]), participants: roster([person('Cara', { completed: true }), person('Dev', { completed: false })]) };
  const going: Activity = { ...activity([person('Cara')]), startDate: '2024-09-07', changeKinds: ['ADD_PERSON', 'REMOVE_PERSON', 'CORRECT', 'ITEM_DATES'],
    facilitators: roster([person('Ada')]), completedStudyItems: [done],
    currentStudyItem: { ...done, name: 'Grade 2', startDate: '2025-09-07', endDate: null, completed: false, completedCount: 0, participants: roster([person('Cara')]) } };
  const html = (props: Partial<React.ComponentProps<typeof ActivityCards>> = {}) =>
    renderToStaticMarkup(<ActivityUiRoot><ActivityCards activity={going} onRow={() => {}} {...props} /></ActivityUiRoot>);
  test('the current rows, then the actions, then Grade 1 with its Completed boxes', () => {
    const out = html({ actions: <div>ACTIONS</div>, onItemDates: () => {} });
    expect(out).toMatch(/aria-label="Cara Example current"[\s\S]*ACTIONS[\s\S]*Grade 1[\s\S]*aria-label="Cara Example completed"[^>]*checked=""/);
    expect(out).toMatch(/aria-label="Dev Example completed"(?![^>]*checked="")/);
    expect(out).toContain('>Edit dates</button>');
    expect(out).not.toContain('Completed (1)');
    expect(out).not.toContain('>Correct</button>');
  });
});

// Q69 (owner, all A): a finished class or group has no rows of its own and no Completed card; each completed grade or
// text is its own section, newest first, open, with its Completed boxes (CORRECT on that item). No Current, no −.
describe('a finished class or group: a section per completed item (Q69)', () => {
  const grade = (name: string, start: string, participants: RosterPerson[]) => ({
    name, shortName: null, title: null, startDate: start, endDate: '2026-05-30', completed: true, completedCount: 1,
    facilitators: roster([person('Ada')]), participants: roster(participants),
  });
  const ended: Activity = {
    ...activity([person('Cara'), person('Rowan', { inSrp: false })]), completed: true, startDate: '2025-09-07', endDate: '2026-05-30',
    facilitators: roster([person('Ada', { canMarkCurrent: true, current: false })]), changeKinds: ['CORRECT', 'ITEM_DATES', 'ENDED_REMOVE', 'ENDED_CURRENT'],
    completedStudyItems: [grade('Grade 2', '2025-09-07', [person('Cara', { completed: true }), person('Rowan', { completed: false })]), grade('Grade 1', '2024-09-07', [person('Cara', { completed: true })])],
  };
  const html = (props: Partial<React.ComponentProps<typeof ActivityCards>> = {}, a: Activity = ended) =>
    renderToStaticMarkup(<ActivityUiRoot><ActivityCards activity={a} {...props} /></ActivityUiRoot>);
  test('each item a section, newest first, with its own Completed boxes; facilitators names only', () => {
    const out = html({ onRow: () => {} });
    expect(out.indexOf('Grade 2')).toBeGreaterThan(-1);
    expect(out.indexOf('Grade 2')).toBeLessThan(out.indexOf('Grade 1'));
    expect(out).toMatch(/Grade 2[\s\S]*aria-label="Rowan Example completed"(?![^>]*checked="")[^>]*>[\s\S]*Grade 1/);
    expect(out.match(/aria-label="Cara Example completed"[^>]*checked=""/g)?.length).toBe(2);
    expect(out).toContain('Ada Example');
    expect(out).not.toContain('aria-label="Ada Example completed"');
  });
  test('no activity-level rows, no Completed card, no Correct, no Current, no − or bin', () => {
    const out = html({ onRow: () => {} });
    expect(out).not.toContain('Completed (2)');
    expect(out).not.toContain('>Correct</button>');
    expect(out).not.toContain('current"');
    expect(out).not.toContain('aria-label="Remove');
    expect(out).not.toContain('aria-label="Delete');
    expect(out).not.toContain('Participants (');
  });
  test('read only without onRow: boxes disabled', () => {
    expect(html()).toMatch(/aria-label="Cara Example completed"[^>]*disabled=""/);
  });
  test('the bin under an item (#662): where that row\'s canDelete, for children and teachers', () => {
    const withBins: Activity = { ...ended, completedStudyItems: [{ ...ended.completedStudyItems[0],
      facilitators: roster([person('Ada', { canDelete: true })]),
      participants: roster([person('Cara', { completed: true, canDelete: true }), person('Rowan', { completed: false })]) }] };
    const out = html({ onRow: () => {} }, withBins);
    expect(out).toContain('aria-label="Delete Cara Example"');
    expect(out).toContain('aria-label="Delete Ada Example"');
    expect(out).not.toContain('aria-label="Delete Rowan Example"');
    expect(html({}, withBins)).not.toContain('aria-label="Delete');
  });
  test('"Edit dates" on the activity and on each item, 44px, only when offered', () => {
    const out = html({ onDates: () => {}, onItemDates: () => {} });
    expect(out).toMatch(/Sep 7, 2025 – ✓ Completed May 30, 2026[\s\S]*<button[^>]*min-height:44px[^>]*>Edit dates<\/button>/);
    expect(out.match(/>Edit dates<\/button>/g)?.length).toBe(3);
    expect(html()).not.toContain('Edit dates');
  });
  test('+ Add for each role, when given', () => {
    const out = html({ teachersAction: <button>+ Add teacher</button>, participantsAction: <button>+ Add child</button> });
    expect(out).toContain('+ Add teacher');
    expect(out).toContain('+ Add child');
  });
});

describe('the page wires the finished-activity screens (#647)', () => {
  test('EndedAddFlow, ActivityDatesFlow, and an item\'s dates (CorrectFlow with its dates only)', async () => {
    const { readFileSync } = await import('node:fs');
    const src = readFileSync(new URL('./ActivityView.tsx', import.meta.url), 'utf8');
    expect(src).toContain('<EndedAddFlow');
    expect(src).toContain('<ActivityDatesFlow');
    expect(src).toMatch(/<CorrectFlow [^>]*edits=\{\{ itemDates: true \}\}/);
    expect(src).not.toContain('CompletedItem');
    expect(src).not.toContain('CollapsibleCard');
    expect(src).not.toContain('onRemove');
    // A finished class's or group's two "+ Add" sit side by side, so each says whom (Q69).
    expect(src).toContain("`+ Add ${facilitatorWords(activity.activityType).one}`");
    expect(src).not.toContain('onCurrent');
  });
});
