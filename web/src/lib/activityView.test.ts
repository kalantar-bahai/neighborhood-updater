import { describe, expect, test } from 'vitest';
import type { Activity, ActivityStudyItem, Roster } from './clusterNotebook/activities';
import {
  ACTIVITY_TYPES, activityTypeFromParam, dateRange, groupByNucleus, itemLabel, othersLines, participantsHeading,
  personName, splitRunning, studyingText, summaryLine, teacherNames, facilitatorWords, participantWords,
} from './activityView';

const roster = (names: string[], others = 0, outsideRegion = 0): Roster => ({
  people: names.map((n, i) => {
    const [firstName, ...rest] = n.split(' ');
    return { individualId: `p${i}`, firstName, familyName: rest.join(' ') || null, coFacilitator: null, completed: null, current: true };
  }),
  others, outsideRegion, total: names.length + others + outsideRegion,
});

const item = (over: Partial<ActivityStudyItem> = {}): ActivityStudyItem => ({
  name: 'Grade 2', shortName: null, title: null, startDate: '2026-09-08', endDate: null, completed: false,
  completedCount: 0, facilitators: roster([]), participants: roster([]), ...over,
});

const cls: Activity = {
  id: 'a1', activityType: 'cc', title: 'Grade 2, Chapel Hill', startDate: '2025-09-07', endDate: null, completed: false,
  nucleusId: 'n-maple', placeName: 'Maple Court', localityName: 'Chapel Hill', rostersReadAt: null, linkedHere: false,
  commentTags: ['Spanish', 'Saturday'], comments: '#Spanish #Saturday Meets at the library.', srpParticipants: 6,
  facilitators: roster(['Ada Example', 'Ben Example']),
  participants: roster(['Cara Example', 'Dev Example', 'Eli Example', 'Fay Example'], 1),
  currentStudyItem: item(), completedStudyItems: [], pendingChanges: [], changeKinds: [], canAddPeopleNotInSrp: false,
};

describe('activity types', () => {
  test("the three educational kinds, by cluster-notebook's code", () => {
    expect(ACTIVITY_TYPES.map(t => [t.code, t.plural])).toEqual([
      ['cc', "Children's Classes"], ['jyg', 'Junior Youth Groups'], ['sc', 'Study Circles'],
    ]);
  });

  test('reads the address back, and nothing else', () => {
    expect(activityTypeFromParam('jyg')?.plural).toBe('Junior Youth Groups');
    expect(activityTypeFromParam('dg')).toBeNull();
    expect(activityTypeFromParam(null)).toBeNull();
  });
});

describe('people', () => {
  test('a full name from its parts, skipping what is missing', () => {
    expect(personName(roster(['Ada Example']).people[0])).toBe('Ada Example');
    expect(personName({ individualId: 'x', firstName: 'Ada', familyName: null, coFacilitator: null, completed: null, current: true })).toBe('Ada');
  });

  test('says who else there is, if anyone', () => {
    expect(othersLines(roster(['A']))).toEqual([]);
    expect(othersLines(roster([], 1))).toEqual(["and 1 other you can't see"]);
    expect(othersLines(roster(['A'], 2, 1))).toEqual(["and 2 others you can't see", 'and 1 outside the region']);
  });

  test('teachers by first name, in order', () => {
    expect(teacherNames(roster(['Ada Example', 'Ben Example']))).toBe('Ada, Ben');
    expect(teacherNames(roster([]))).toBe('');
  });

  test("the participants heading counts everyone, and adds SRP's total only when it differs", () => {
    expect(participantsHeading(cls)).toBe('Participants (5; SRP has 6)');
    expect(participantsHeading({ ...cls, srpParticipants: 5 })).toBe('Participants (5)');
    expect(participantsHeading({ ...cls, srpParticipants: null })).toBe('Participants (5)');
  });
});

describe('study items', () => {
  // Confirmed with cluster-notebook 2026-12-03: name is what people recognise, title the long name, shortName SRP's code.
  test('the name, with the title after it when it differs; the code only when nothing else', () => {
    expect(itemLabel(item({ name: 'Book 1', shortName: 'B1', title: 'Reflections on the Life of the Spirit' }))).toBe('Book 1 · Reflections on the Life of the Spirit');
    expect(itemLabel(item({ name: 'Grade 2', shortName: 'G2', title: 'Grade 2' }))).toBe('Grade 2');
    expect(itemLabel(item({ name: null, shortName: 'B3 (G2)', title: null }))).toBe('B3 (G2)');
  });

  test('a class or group: what it studies now and since when', () => {
    expect(studyingText(cls)).toBe('Now studying Grade 2 since Sep 8, 2026');
    expect(studyingText({ ...cls, currentStudyItem: item({ startDate: null }) })).toBe('Now studying Grade 2');
  });

  test('a study circle: just the book', () => {
    expect(studyingText({ ...cls, activityType: 'sc', currentStudyItem: item({ name: 'Book 1' }) })).toBe('Studying Book 1');
  });

  test('nothing current', () => {
    expect(studyingText({ ...cls, currentStudyItem: null })).toBeNull();
  });

  test('date ranges', () => {
    expect(dateRange('2025-09-07', '2026-06-30')).toBe('Sep 7, 2025 – Jun 30, 2026');
    expect(dateRange('2025-09-07', null)).toBe('from Sep 7, 2025');
    expect(dateRange(null, null)).toBe('');
  });
});

describe('summaryLine', () => {
  test('title · since · participants · teachers', () => {
    expect(summaryLine(cls)).toBe('Grade 2, Chapel Hill · since Sep 8, 2026 · 5 participants · Ada, Ben');
  });

  test('leaves out what is not known, and says 1 participant', () => {
    expect(summaryLine({ ...cls, currentStudyItem: null, facilitators: roster([]), participants: roster(['Cara Example']) }))
      .toBe('Grade 2, Chapel Hill · 1 participant');
  });
});

describe('lists', () => {
  const finished = { ...cls, id: 'a2', completed: true };
  const annex = { ...cls, id: 'a3', nucleusId: 'n-annex', placeName: 'Maple Annex' };

  test('running and completed apart, keeping the order given', () => {
    const newer = { ...cls, id: 'a4' };
    expect(splitRunning([newer, finished, cls])).toEqual({ running: [newer, cls], completed: [finished] });
  });

  test('grouped by neighbourhood in the order given, skipping empty ones', () => {
    const order = [{ id: 'n-maple', name: 'Maple Court' }, { id: 'n-annex', name: 'Maple Annex' }, { id: 'n-cedar', name: 'Cedar Walk' }];
    expect(groupByNucleus([annex, cls, finished], order)).toEqual([
      { nucleusId: 'n-maple', name: 'Maple Court', running: [cls], completed: [finished] },
      { nucleusId: 'n-annex', name: 'Maple Annex', running: [annex], completed: [] },
    ]);
  });

  test('a neighbourhood not in the order goes last, by its place name, not lost', () => {
    expect(groupByNucleus([{ ...cls, nucleusId: 'n-x', placeName: 'Elsewhere' }], [{ id: 'n-maple', name: 'Maple Court' }]).map(g => g.name)).toEqual(['Elsewhere']);
  });
});


describe('facilitatorWords (owner, Q279)', () => {
  test('a study circle has tutors, a children\'s class teachers, a junior youth group animators', () => {
    expect(facilitatorWords('sc')).toEqual({ one: 'tutor', a: 'a tutor', many: 'tutors', Many: 'Tutors', doing: 'tutoring' });
    expect(facilitatorWords('cc')).toEqual({ one: 'teacher', a: 'a teacher', many: 'teachers', Many: 'Teachers', doing: 'teaching' });
    expect(facilitatorWords('jyg')).toEqual({ one: 'animator', a: 'an animator', many: 'animators', Many: 'Animators', doing: 'animating' });
  });
});

describe('participantWords (coordinator 2026-12-24, Q279)', () => {
  test("a study circle's participants, a junior youth group's junior youth, a children's class's children", () => {
    expect(participantWords('sc')).toEqual({ a: 'a participant', many: 'participants', Many: 'Participants' });
    expect(participantWords('jyg')).toEqual({ a: 'a junior youth', many: 'junior youth', Many: 'Junior youth' });
    expect(participantWords('cc')).toEqual({ a: 'a child', many: 'children', Many: 'Children' });
  });
});
