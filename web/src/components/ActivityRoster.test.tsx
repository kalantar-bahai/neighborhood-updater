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
  changeKinds: [], canAddPeopleNotInSrp: true,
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
