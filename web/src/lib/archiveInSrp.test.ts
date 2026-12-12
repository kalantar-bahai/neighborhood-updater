import { describe, expect, test } from 'vitest';
import type { PersonArchive } from './clusterNotebook';
import {
  alreadyDoneText, archiveInSrpConfirm, archiveOpen, archiveStatusText, archiveStepText, currentStep, stopReason,
  unarchiveInSrpConfirm, archiveView, throughSrp, type ArchiveEffects,
} from './archiveInSrp';
import type { PersonDetails } from './clusterNotebook';

const ALL: ArchiveEffects = { household: true, roles: 2, login: true, openActivities: 1 };
const NONE: ArchiveEffects = { household: false, roles: 0, login: false, openActivities: 0 };
const req = (over: Partial<PersonArchive> = {}): PersonArchive => ({
  id: 'a1', individualId: 'p1', action: 'ARCHIVE', status: 'RUNNING', code: null, message: null,
  requestedAt: '2026-12-11T10:00:00Z', finishedAt: null, requestedBy: null,
  effects: ALL,
  steps: [
    { kind: 'HERE', done: true, error: null },
    { kind: 'EDITS', done: true, error: null }, { kind: 'HOUSEHOLD', done: false, error: null },
    { kind: 'ARCHIVE', done: false, error: null }, { kind: 'LOCAL', done: false, error: null },
  ], ...over,
});

describe('archiveInSrpConfirm', () => {
  test('says what happens at once and what follows, with the name and "they"', () => {
    expect(archiveInSrpConfirm('Ada Example', ALL)).toEqual({
      question: 'Archive Ada Example?',
      now: 'Now: they leave their household, their roles end and their access to the app is removed.',
      then: "Then: they're archived in SRP and then here, and come off activities that haven't ended. Completed activities, grades and books stay in their history. This can take a few minutes; you can close this.",
    });
  });
  test('lists only what applies: one role, no household, no login', () => {
    expect(archiveInSrpConfirm('Ada Example', { ...NONE, roles: 1 }).now).toBe('Now: their role ends.');
    expect(archiveInSrpConfirm('Ada Example', { ...NONE, login: true }).now).toBe('Now: their access to the app is removed.');
  });
  test('says nothing about "now" when nothing changes at once, and nothing about activities when they are on none', () => {
    const c = archiveInSrpConfirm('Ada Example', NONE);
    expect(c.now).toBeNull();
    expect(c.then).toBe("Then: they're archived in SRP and then here. This can take a few minutes; you can close this.");
  });
  test('never uses he or she', () => {
    const text = Object.values(archiveInSrpConfirm('Ada Example', ALL)).join(' ') + unarchiveInSrpConfirm('Ada Example').join(' ');
    expect(text).not.toMatch(/\b(he|she|his|her|him)\b/i);
  });
});

describe('unarchiveInSrpConfirm', () => {
  test('says it goes through SRP first and restores nothing', () => {
    expect(unarchiveInSrpConfirm('Ada Example')).toEqual(['Unarchive Ada Example?',
      "They're unarchived in SRP and then here. Their access, roles, household and activities are not restored; add them back by hand. This can take a few minutes; you can close this."]);
  });
});

describe('progress', () => {
  test('a request is open while pending, running or waiting', () => {
    expect(['PENDING', 'RUNNING', 'WAITING'].map(s => archiveOpen(req({ status: s as PersonArchive['status'] })))).toEqual([true, true, true]);
    expect(['DONE', 'FAILED', 'ABANDONED'].map(s => archiveOpen(req({ status: s as PersonArchive['status'] })))).toEqual([false, false, false]);
    expect(archiveOpen(null)).toBe(false);
  });
  test('the status line in plain words, both ways', () => {
    expect(archiveStatusText(req())).toBe('Being archived in SRP…');
    expect(archiveStatusText(req({ action: 'UNARCHIVE', status: 'WAITING' }))).toBe('Being unarchived in SRP…');
    expect(archiveStatusText(req({ status: 'FAILED' }))).toBe('Archiving stopped.');
    expect(archiveStatusText(req({ action: 'UNARCHIVE', status: 'FAILED' }))).toBe('Unarchiving stopped.');
    expect(archiveStatusText(req({ status: 'DONE' }))).toBeNull();
  });
  test('the first step, done when filed, names only what applied', () => {
    expect(archiveStepText(req(), 'HERE')).toBe('Leave their household, end their roles and remove their access to the app');
    expect(archiveStepText(req({ effects: { ...NONE, roles: 1 } }), 'HERE')).toBe('End their role');
    expect(archiveStepText(req({ effects: NONE }), 'HERE')).toBe('Nothing left to change here');
    expect(archiveStepText(req({ effects: null }), 'HERE')).toBe('Changes here: household, roles and access, where these applied');
  });
  test('each step in plain words; LOCAL depends on the direction', () => {
    expect(['EDITS', 'HOUSEHOLD', 'ARCHIVE', 'LOCAL'].map(k => archiveStepText(req(), k))).toEqual([
      'Send their changes still waiting for SRP', 'SRP takes the household change', 'Archive in SRP',
      "Archive here, and take them off activities that haven't ended"]);
    expect(['UNARCHIVE', 'LOCAL'].map(k => archiveStepText(req({ action: 'UNARCHIVE', effects: null }), k))).toEqual(['Unarchive in SRP', 'Make them active here again']);
    expect(archiveStepText(req(), 'SOMETHING_NEW')).toBe('SOMETHING_NEW');
  });
  test('the current step is the first not done, while the request is open', () => {
    expect(currentStep(req())).toBe(2);
    expect(currentStep(req({ status: 'FAILED' }))).toBe(-1);
    expect(currentStep(req({ steps: req().steps.map(s => ({ ...s, done: true })) }))).toBe(-1);
  });
});

describe('stopReason', () => {
  test("shows the server's message as it stands", () => {
    expect(stopReason(req({ status: 'FAILED', code: 'IN_SRP_HOUSEHOLD', message: 'SRP still has them in a household.' }))).toBe('SRP still has them in a household.');
  });
  test('a generic line for SRP_REFUSED and ERROR, whose messages end in technical detail', () => {
    expect(stopReason(req({ status: 'FAILED', code: 'SRP_REFUSED', message: 'SRP said no: HTTP 500 at /x' }))).toBe('SRP refused it.');
    expect(stopReason(req({ status: 'FAILED', code: 'ERROR', message: 'KeyError: foo' }))).toBe('Something went wrong.');
  });
  test('a plain fallback with no message', () => {
    expect(stopReason(req({ status: 'FAILED', code: 'OUTCOME_UNKNOWN', message: null }))).toBe("It didn't finish.");
  });
});

describe('alreadyDoneText', () => {
  test('archive: lists only what the request did at once (its effects), and that it stays', () => {
    expect(alreadyDoneText(req())).toBe('Already done, and it stays: they left their household, their roles ended and their access to the app was removed.');
    expect(alreadyDoneText(req({ effects: { ...NONE, roles: 1 } }))).toBe('Already done, and it stays: their role ended.');
    expect(alreadyDoneText(req({ effects: NONE }))).toBeNull();
  });
  test('archive with no effects recorded: says so without claiming any of it', () => {
    expect(alreadyDoneText(req({ effects: null }))).toBe(
      'What changed here when it was requested stays: leaving their household, ending their roles and removing their access, where these applied.');
  });
  test('unarchive changes nothing at once', () => {
    expect(alreadyDoneText(req({ action: 'UNARCHIVE', effects: null }))).toBeNull();
  });
});

describe('archiveView', () => {
  const person = (over: Partial<PersonDetails>) => ({
    individual: { id: 'p1', firstName: 'Ada', familyName: 'Example', inSrp: true }, canArchive: true, archivedAt: null, archive: null, ...over,
  }) as unknown as PersonDetails;
  test('nothing at all while canArchive is false, as for someone in SRP before archiving in SRP is switched on', () => {
    expect(archiveView(person({ canArchive: false }))).toBe('none');
    expect(archiveView(person({ canArchive: false, archive: req() }))).toBe('none');
    expect(archiveView(person({ canArchive: undefined }))).toBe('none');
  });
  test('progress while a request is open; no offer then', () => {
    expect(archiveView(person({ archive: req({ status: 'WAITING' }) }))).toBe('progress');
  });
  test('stopped when the latest request failed and they are as they were', () => {
    expect(archiveView(person({ archive: req({ status: 'FAILED' }) }))).toBe('stopped');
    expect(archiveView(person({ archivedAt: '2026-12-01T00:00:00Z', archive: req({ action: 'UNARCHIVE', status: 'FAILED' }) }))).toBe('stopped');
  });
  test('the offer otherwise, including after a stop that a later change overtook', () => {
    expect(archiveView(person({}))).toBe('offer');
    expect(archiveView(person({ archive: req({ status: 'DONE' }), archivedAt: '2026-12-11T00:00:00Z' }))).toBe('offer');
    expect(archiveView(person({ archive: req({ status: 'FAILED' }), archivedAt: '2026-12-11T00:00:00Z' }))).toBe('offer');
  });
});

describe('throughSrp', () => {
  test('someone in SRP, or archived in SRP, goes through SRP', () => {
    const d = (inSrp: boolean, archivedIn: 'HERE' | 'SRP' | null) => ({ individual: { inSrp }, archivedIn }) as unknown as PersonDetails;
    expect([throughSrp(d(true, null)), throughSrp(d(false, 'SRP')), throughSrp(d(false, 'HERE')), throughSrp(d(false, null))]).toEqual([true, true, false, false]);
  });
});
