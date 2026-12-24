import { describe, expect, test } from 'vitest';
import {
  allowedActions, changeBanner, completeSummary, completionChoices, defaultNextStart, hiddenCompletionLine, hiddenContinuingLine, itemPeople, continuingChoices, dayAfter, localToday, nextItemChoices, removeLabel, validateCompletion,
} from './activityEdit';

const person = (name: string, current = true, id: string | null = name.toLowerCase()) => ({ id, name, current });

describe('dates', () => {
  test("today as a local date, and the day after (across a month's end)", () => {
    expect(localToday(new Date(2026, 11, 3, 23, 30))).toBe('2026-12-03');
    expect(dayAfter('2026-12-03')).toBe('2026-12-04');
    expect(dayAfter('2026-12-31')).toBe('2027-01-01');
  });
});

describe('completionChoices', () => {
  test('everyone who took part; those no longer coming listed but not ticked', () => {
    expect(completionChoices([person('Cara Example'), person('Fern Example', false)])).toEqual([
      { key: 'cara example', name: 'Cara Example', done: true, note: '', readOnly: false },
      { key: 'fern example', name: 'Fern Example', done: false, note: 'no longer coming', readOnly: false },
    ]);
  });

  // Coordinator 2026-12-03 (with cluster-notebook): never look as if we decided their completion.
  test('someone SRP lists with no record here: read only, recorded as completed', () => {
    expect(completionChoices([person('Ivy Example', true, null)])).toEqual([
      { key: 'srp:Ivy Example', name: 'Ivy Example', done: true, note: 'recorded as completed; change it in SRP', readOnly: true },
    ]);
  });
});

describe('hiddenCompletionLine', () => {
  test('people the user cannot see are recorded as completed', () => {
    expect(hiddenCompletionLine(0)).toBeNull();
    expect(hiddenCompletionLine(1)).toBe("and 1 other you can't see (recorded as completed)");
    expect(hiddenCompletionLine(2)).toBe("and 2 others you can't see (recorded as completed)");
  });
});

describe('continuingChoices', () => {
  test('only the current participants, all ticked', () => {
    expect(continuingChoices([person('Cara Example'), person('Fern Example', false)])).toEqual([
      { key: 'cara example', name: 'Cara Example', on: true },
    ]);
  });
});

describe('nextItemChoices', () => {
  const grades = [{ id: 'g1', name: 'Grade 1' }, { id: 'g2', name: 'Grade 2' }, { id: 'g3', name: 'Grade 3' }];

  test('defaults to the next one; the current one again is offered as "(again)"; any other may be picked', () => {
    expect(nextItemChoices(grades, 'g2')).toEqual({
      options: [{ id: 'g1', label: 'Grade 1' }, { id: 'g2', label: 'Grade 2 (again)' }, { id: 'g3', label: 'Grade 3' }],
      defaultId: 'g3',
    });
  });

  test('after the last one, defaults to it again', () => {
    expect(nextItemChoices(grades, 'g3').defaultId).toBe('g3');
  });

  test('nothing current: the first', () => {
    expect(nextItemChoices(grades, null).defaultId).toBe('g1');
    expect(nextItemChoices([], null)).toEqual({ options: [], defaultId: null });
  });
});

describe('validateCompletion', () => {
  const today = '2026-12-03';
  test('a date is needed, and not in the future', () => {
    expect(validateCompletion({ completedOn: '', today })).toBe('Enter the date it was completed.');
    expect(validateCompletion({ completedOn: '2026-12-04', today })).toBe("The date can't be in the future.");
    expect(validateCompletion({ completedOn: today, today })).toBeNull();
  });

  test('the next one starts on or after the completion date', () => {
    expect(validateCompletion({ completedOn: today, today, nextStart: '2026-12-02' })).toBe('The next one starts on or after the day this one was completed.');
    expect(validateCompletion({ completedOn: today, today, nextStart: '' })).toBe('Enter the starting date.');
    expect(validateCompletion({ completedOn: today, today, nextStart: '2026-12-04' })).toBeNull();
  });
});

describe('completeSummary', () => {
  test('what the banner says while it is sent', () => {
    expect(completeSummary('Grade 2', { next: 'Grade 2', again: true, start: '2026-12-04' })).toBe('Grade 2 completed; Grade 2 again from Dec 4, 2026');
    expect(completeSummary('Grade 2', { next: 'Grade 3', again: false, start: '2026-12-04' })).toBe('Grade 2 completed; Grade 3 from Dec 4, 2026');
    expect(completeSummary('Grade 2', null)).toBe('Grade 2 completed; the class ended');
  });
});

describe('removeLabel', () => {
  test('says what the − does, for screen readers', () => {
    expect(removeLabel('Cara Example', 'participant', 'sc')).toBe('Remove Cara Example (no longer attending)');
    expect(removeLabel('Ada Example', 'facilitator', 'cc')).toBe('Remove Ada Example (no longer teaching)');
    expect(removeLabel('Ada Example', 'facilitator', 'sc')).toBe('Remove Ada Example (no longer tutoring)');
    expect(removeLabel('Ada Example', 'facilitator', 'jyg')).toBe('Remove Ada Example (no longer animating)');
  });
});

describe('changeBanner', () => {
  const change = (status: string, code: string | null = null, message: string | null = null) =>
    ({
      id: 'c1', activityId: 'a1', kind: 'REMOVE_PERSON' as const, summary: 'Fern Example no longer attending', status: status as never, code, message, requestedAt: 't',
      people: [], endDate: null, item: null, next: null, startDate: null, activityType: null, nucleusId: null,
    });

  // Owner 2026-12-03 (#270): no indicator while a change waits for SRP; the page already shows it.
  test('waiting or being sent: nothing', () => {
    expect(changeBanner(change('PENDING'))).toBeNull();
    expect(changeBanner(change('PENDING', 'SRP_CANNOT_TAKE_YET'))).toBeNull();
    expect(changeBanner(change('SENDING'))).toBeNull();
    expect(changeBanner(change('DONE'))).toBeNull();
  });

  // An outcome, worded like a refused person move: the reason, and that it was undone.
  test("refused: SRP's reason, and that it was undone", () => {
    expect(changeBanner(change('REFUSED', 'SRP_REFUSED', 'Grade not allowed'))).toEqual({
      text: 'SRP refused “Fern Example no longer attending”: Grade not allowed. It was undone.', action: 'dismiss', tone: 'error',
    });
    expect(changeBanner(change('REFUSED', 'SRP_REFUSED'))?.text).toBe('SRP refused “Fern Example no longer attending”. It was undone.');
  });

  // cluster-notebook 2026-12-06 (their #331): a merge's roster move. Dismiss only hides it; the merge itself records the stop.
  test('a merge move that stopped points to Merge people', () => {
    const m = (status: string, message: string | null = null) => ({ ...change(status, 'SRP_REFUSED', message), kind: 'MERGE_MOVE' as const, summary: 'Cara Example replaced by Ben Example (merge)' });
    expect(changeBanner(m('REFUSED', 'Not allowed'))).toEqual({
      text: 'SRP refused “Cara Example replaced by Ben Example (merge)”: Not allowed. This is part of a merge: see Merge people on the Admin page.', action: 'dismiss', tone: 'error',
    });
    expect(changeBanner(m('FAILED'))?.text).toBe('“Cara Example replaced by Ben Example (merge)” couldn\'t be sent to SRP. This is part of a merge: see Merge people on the Admin page.');
    expect(changeBanner(m('PENDING'))).toBeNull();
  });

  test('a kind this app does not know is still shown by its summary', () => {
    const u = { ...change('REFUSED', 'SRP_REFUSED'), kind: 'SOMETHING_NEW' as never };
    expect(changeBanner(u)?.text).toBe('SRP refused “Fern Example no longer attending”. It was undone.');
  });

  test('SRP changed meanwhile: nothing sent, and reload', () => {
    expect(changeBanner(change('REFUSED', 'SRP_CHANGED', 'SRP has Grade 3 in progress'))?.text)
      .toBe("SRP changed since this page was loaded, so “Fern Example no longer attending” wasn't sent: SRP has Grade 3 in progress. Reload the page to see what SRP has now.");
  });

  test('failed: undone; or, with no answer from SRP, check SRP', () => {
    expect(changeBanner(change('FAILED'))?.text).toBe('“Fern Example no longer attending” couldn\'t be sent to SRP. It was undone.');
    expect(changeBanner(change('FAILED', 'OUTCOME_UNKNOWN', 'check SRP'))?.text)
      .toBe("SRP didn't answer, so “Fern Example no longer attending” may or may not be in SRP. Check SRP before trying again. (check SRP)");
  });
});

describe('itemPeople', () => {
  const roster = (people: { individualId: string | null; firstName: string; current: boolean | null }[]) => ({
    people: people.map(p => ({ ...p, familyName: 'Example', coFacilitator: null, completed: null })), others: 0, outsideRegion: 0, total: people.length,
  });

  test('only false means no longer coming; null (not said) counts as current', () => {
    expect(itemPeople(roster([
      { individualId: 'i1', firstName: 'Cara', current: null },
      { individualId: 'i2', firstName: 'Fern', current: false },
      { individualId: null, firstName: 'Ivy', current: true },
    ]))).toEqual([
      { id: 'i1', name: 'Cara Example', current: true },
      { id: 'i2', name: 'Fern Example', current: false },
      { id: null, name: 'Ivy Example', current: true },
    ]);
  });
});

describe('defaultNextStart', () => {
  // Coordinator 2026-12-03: the day after completion, unless that is in the future; then the completion date.
  test('the day after an earlier completion; the same day for one today', () => {
    expect(defaultNextStart('2026-12-01', '2026-12-03')).toBe('2026-12-02');
    expect(defaultNextStart('2026-12-02', '2026-12-03')).toBe('2026-12-03');
    expect(defaultNextStart('2026-12-03', '2026-12-03')).toBe('2026-12-03');
  });
});

describe('hiddenContinuingLine', () => {
  // Coordinator 2026-12-03: people the user can't see continue, as SRP itself does.
  test('people the user cannot see continue', () => {
    expect(hiddenContinuingLine(0)).toBeNull();
    expect(hiddenContinuingLine(1)).toBe("and 1 other you can't see (continues)");
    expect(hiddenContinuingLine(3)).toBe("and 3 others you can't see (continue)");
  });
});

describe('allowedActions', () => {
  const act = (over: object = {}) => ({ completed: false, currentStudyItem: { name: 'Grade 2' }, pendingChanges: [], changeKinds: [], ...over }) as never;
  const all = ['ADD_PERSON', 'REMOVE_PERSON', 'COMPLETE', 'SUSPEND', 'CORRECT', 'LINK'];

  // Coordinator 2026-12-03: an action shows only when cluster-notebook says this caller may ask for its kind.
  test('each action follows its kind', () => {
    expect(allowedActions(act({ changeKinds: ['ADD_PERSON', 'CORRECT'] }))).toEqual({ add: true, remove: false, complete: false, suspend: false, correct: true });
    expect(allowedActions(act({ changeKinds: all }))).toEqual({ add: true, remove: true, complete: true, suspend: true, correct: true });
    expect(allowedActions(act())).toEqual({ add: false, remove: false, complete: false, suspend: false, correct: false });
  });

  test('an ended activity can only have its completed grades corrected', () => {
    expect(allowedActions(act({ completed: true, changeKinds: all }))).toEqual({ add: false, remove: false, complete: false, suspend: false, correct: true });
  });

  test('nothing to complete without a current grade', () => {
    expect(allowedActions(act({ currentStudyItem: null, changeKinds: all })).complete).toBe(false);
  });

  test('while a completion or suspension waits for SRP, only corrections', () => {
    const waiting = { kind: 'COMPLETE', status: 'PENDING' };
    expect(allowedActions(act({ changeKinds: all, pendingChanges: [waiting] }))).toEqual({ add: false, remove: false, complete: false, suspend: false, correct: true });
    expect(allowedActions(act({ changeKinds: all, pendingChanges: [{ ...waiting, status: 'REFUSED' }] })).add).toBe(true);
  });
});
