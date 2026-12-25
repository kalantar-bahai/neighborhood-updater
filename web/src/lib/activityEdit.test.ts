import { describe, expect, test } from 'vitest';
import { changeBanner } from './activityEdit';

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
