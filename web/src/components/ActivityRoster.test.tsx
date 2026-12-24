import { describe, expect, test } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { ActivityCards } from './ActivityView';
import ActivityUiRoot from './ActivityUi';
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
