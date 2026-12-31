import { describe, expect, test } from 'vitest';
import type { PersonAccess } from './clusterNotebook';
import { deferredLine, inviteHeading, inviteStepView } from './inviteStep';

const access = (o: Partial<PersonAccess> = {}): PersonAccess => ({
  hasAccount: false, accessRemovedAt: null, invitationState: 'NONE', invitationExpiresAt: null, invitationId: null,
  deferral: null, canInvite: true, canDefer: true, ...o,
});

// #673 (Q314): the step after a role that grants access is given; never a hard-coded list of roles.
describe('inviteStepView', () => {
  test('offered for an access role to someone with no account and no live invitation', () => {
    expect(inviteStepView(access(), true)).toBe('offer');
    expect(inviteStepView(access({ invitationState: 'EXPIRED' }), true)).toBe('offer');
    expect(inviteStepView(access({ accessRemovedAt: '2026-10-14T00:00:00Z' }), true)).toBe('offer');
  });
  test('nothing for a role without access, an account, a pending invitation, an unreadable person, or no right to invite', () => {
    expect(inviteStepView(access(), false)).toBeNull();
    expect(inviteStepView(access({ hasAccount: true }), true)).toBeNull();
    expect(inviteStepView(access({ invitationState: 'PENDING' }), true)).toBeNull();
    expect(inviteStepView(null, true)).toBeNull();
    expect(inviteStepView(access({ canInvite: false }), true)).toBeNull();
  });
  test('deferred: the grey line, not the step (Q2)', () => {
    expect(inviteStepView(access({ invitationState: 'DEFERRED', deferral: { deferredAt: '2026-12-31T10:00:00Z', deferredBy: null } }), true)).toBe('deferred');
  });
});

test('inviteHeading names the role and the person (Q3)', () => {
  expect(inviteHeading('accompanier', 'Jane')).toBe('Accompanying: invite Jane to sign in?');
  expect(inviteHeading('abm-assistant', 'Jane')).toBe('ABM assistant: invite Jane to sign in?');
});

test('deferredLine: an easy-to-read date (Q286)', () => {
  expect(deferredLine('2026-12-31T10:00:00Z')).toBe('invitation deferred Dec 31, 2026');
});
