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

// #572 (owner, Q279): the facilitators' card and their "−" say the type's word.
describe('facilitator words by type (#572)', () => {
  const withFacilitator = (activityType: Activity['activityType']): Activity => ({ ...activity([]), activityType, facilitators: roster([person('Ada')]) });
  const html = (a: Activity) => renderToStaticMarkup(<ActivityUiRoot><ActivityCards activity={a} onRemove={() => () => {}} /></ActivityUiRoot>);
  test('a study circle has tutors', () => {
    expect(html(withFacilitator('sc'))).toContain('>Tutors<');
    expect(html(withFacilitator('sc'))).toContain('aria-label="Remove Ada Example (no longer tutoring)"');
  });
  test("a children's class has teachers, a junior youth group animators", () => {
    expect(html(withFacilitator('cc'))).toContain('>Teachers<');
    expect(html(withFacilitator('jyg'))).toContain('>Animators<');
    expect(html(withFacilitator('jyg'))).toContain('(no longer animating)');
  });
});

// #635 (owner 2026-12-29): someone just added has a "−" while their add waits, on every activity type, until it is sent.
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
  test.each(['sc', 'cc', 'jyg'] as const)('%s: PENDING shows it, SENDING does not', code => {
    expect(html(waiting(code, 'PENDING'))).toMatch(/aria-label="Remove Zed Newcomer[^"]*"/);
    expect(html(waiting(code, 'SENDING'))).toContain('Zed Newcomer');
    expect(html(waiting(code, 'SENDING'))).not.toMatch(/aria-label="Remove Zed Newcomer/);
  });
});

// #640 (owner, tutor desk Q31): a study circle shows its finished books, with Correct when cluster-notebook gives it.
describe('a study circle shows its finished books (#640)', () => {
  const book = { name: 'Book 1', shortName: 'B1', title: 'Reflections on the Life of the Spirit', startDate: '2025-09-07', endDate: '2025-12-01',
    completed: true, completedCount: 1, facilitators: roster([person('Ada')]), participants: roster([person('Cara', { completed: true })]) };
  const circle: Activity = { ...activity([]), activityType: 'sc', completed: true, completedStudyItems: [book] };
  const html = (onCorrect?: (i: number) => void) => renderToStaticMarkup(<ActivityUiRoot><ActivityCards activity={circle} onCorrect={onCorrect} /></ActivityUiRoot>);
  test('the Completed card', () => {
    expect(html()).toContain('Completed (1)');
    expect(html()).not.toContain('>Correct</button>');
  });
  test('Correct is 44px to tap', async () => {
    const { readFileSync } = await import('node:fs');
    const src = readFileSync(new URL('./ActivityView.tsx', import.meta.url), 'utf8');
    expect(src).toMatch(/onClick=\{onCorrect\} style=\{\{ \.\.\.BTN, minHeight: 44 \}\}>Correct</);
    expect(src).not.toMatch(/activityType === 'sc' \? \[\]/);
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
    expect(html({ onDates: () => {} })).toMatch(/ended May 30, 2026[\s\S]*<button[^>]*min-height:44px[^>]*>Edit dates<\/button>/);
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
