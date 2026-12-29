import { describe, test, expect } from 'vitest';
import { clusterNotebookErrorResponse, signInServiceText } from './clusterNotebookError';
import { ClusterNotebookCodedError, ClusterNotebookForbiddenError } from './clusterNotebook';
import { ACCOUNT_MESSAGES } from './accessRoute';

describe('clusterNotebookErrorResponse', () => {
  test('maps ClusterNotebookForbiddenError to a 403 with our own message, not cluster-notebook\'s raw text', async () => {
    const res = clusterNotebookErrorResponse(new ClusterNotebookForbiddenError('cluster-notebook denied this request (FORBIDDEN)'));
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body).toEqual({ error: "You don't have permission to make this change." });
  });

  test('maps any other Error to a 502 with the raw message', async () => {
    const res = clusterNotebookErrorResponse(new Error('cluster-notebook request failed: 500 Internal Server Error'));
    expect(res.status).toBe(502);
    const body = await res.json();
    expect(body).toEqual({ error: 'cluster-notebook request failed: 500 Internal Server Error' });
  });

  test('maps a non-Error throw to a 502 with a generic message', async () => {
    const res = clusterNotebookErrorResponse('not an Error object');
    expect(res.status).toBe(502);
    const body = await res.json();
    expect(body).toEqual({ error: 'Unexpected error contacting cluster-notebook' });
  });

  test.each([
    ['NAME_TAKEN', 409, 'That name is already used by another nucleus.'],
    ['SRP_NAME_CLASH', 409, 'That name is already used in this locality (in SRP or here).'],
    ['SRP_ACTION_PENDING', 409, 'An SRP change for this nucleus is still pending. Try again once it finishes.'],
    ['SRP_ALREADY_LINKED', 409, 'This nucleus is already in SRP.'],
    ['SRP_NOT_AT_LOCALITY', 400, 'Choose a locality for this nucleus before sending it to SRP.'],
    ['SRP_NOT_NEIGHBORHOOD', 400, 'Only Neighborhood nuclei can be sent to SRP.'],
    ['SRP_IS_NEIGHBOURHOOD', 409, 'upstream: 3 groups in use'],
    ['SRP_NOT_DEFAULT', 409, "This nucleus isn't the home nucleus of its SRP neighbourhood, so it can't be changed in SRP from here."],
    ['SRP_FN_HAS_NO_HOME', 409, 'This neighbourhood in SRP has no home nucleus. Ask an admin.'],
    ['LOCATION_NOT_FOUND', 400, "That place doesn't exist any more. Reload and try again."],
    ['NOT_A_PLACE', 400, 'People can only be moved to a locality or a neighbourhood in SRP.'],
    ['SELF_LOCKOUT', 409, "You can't end your own last admin role here."],
    ['PART_OF_MERGE', 409, 'This change is part of a merge. Stop the merge under Merge people on the Admin page instead.'],
    ['UNKNOWN_ROLE', 400, "That role can't be given here."],
    ['ENTITY_REQUIRED', 400, 'Choose where the role applies.'],
    ['NOT_FOUND', 404, 'Not found.'],
    ['EMAIL_IN_USE', 409, 'This address belongs to someone else.'],
    ['ALREADY_HAS_ACCESS', 409, 'That person already has access.'],
    ['INVITATION_PENDING', 409, 'An invitation is already pending; resend it instead.'],
    ['NOT_PENDING', 409, 'This invitation is no longer pending.'],
    ['BAD_INPUT', 400, 'upstream: 3 groups in use'],
    ['CLERK_ERROR', 502, 'The sign-in service refused this: upstream: 3 groups in use.'],
    ['INVITE_AGAIN', 409, 'Their login was deleted. Invite them again.'],
    ['LOGIN_NOT_DELETED', 502, 'Access removed; delete the login in the Clerk dashboard.'],
    ['IN_SRP', 409, 'upstream: 3 groups in use'],
    ['MAY_BE_IN_SRP', 409, 'upstream: 3 groups in use'],
    ['ON_ITS_WAY_TO_SRP', 409, 'upstream: 3 groups in use'],
    ['HAS_LOGIN', 409, 'upstream: 3 groups in use'],
    ['HOUSEHOLD_MEMBERS', 409, 'upstream: 3 groups in use'],
    ['ON_A_ROSTER', 409, 'upstream: 3 groups in use'],
    ['ACTIVITY_CHANGE_WAITING', 409, 'upstream: 3 groups in use'],
    ['IN_USE', 409, 'upstream: 3 groups in use'],
    ['CLERK_NOT_CONFIGURED', 503, "Invitations aren't set up yet."],
    ['HAS_MEMBERS', 409, 'This nucleus has members. Choose whether to move them in or end their memberships.'],
    ['NEEDS_LOCALITY', 400, 'Choose a locality first. A Neighborhood must be in a locality.'],
    ['MEMBER_ON_NEIGHBORHOOD', 400, "A Neighborhood's people are its residents. Tick Resident instead."],
    ['PARENT_CYCLE', 400, "A nucleus can't be its own parent, or be placed under one of its own children (or their children)."],
    ['PARENT_OTHER_CLUSTER', 400, 'A parent nucleus must be in the same cluster.'],
    ['CONTACT_MUST_STAY', 409, "That person is their family's contact. Make someone else the contact first."],
    ['ALREADY_IN_HOUSEHOLD', 409, "That person's family changed. The list has been refreshed; try again."],
    ['NOT_IN_HOUSEHOLD', 409, "That person's family changed. The list has been refreshed; try again."],
    ['NOT_A_MEMBER', 409, "That person isn't in this family any more. The list has been refreshed."],
    ['DIFFERENT_PLACE', 409, 'That person lives somewhere else. Move them here first (People card).'],
    ['HOUSEHOLD_NOT_FOUND', 409, 'That family or person no longer exists. The list has been refreshed.'],
    ['INDIVIDUAL_NOT_FOUND', 409, 'That family or person no longer exists. The list has been refreshed.'],
    ['PARENT_FORBIDDEN', 403, "You can't put a nucleus under one you can't edit."],
    ['NUCLEUS_NOT_FOUND', 404, 'Nucleus not found.'],
    ['SPACE_NOT_FOUND', 404, "That space wasn't found. It may have been removed."],
    ['RECORD_NOT_FOUND', 404, "That record wasn't found. It may have been removed."],
    ['UNKNOWN_KIND', 400, 'Choose a kind from the list.'],
    ['BAD_COUNT', 400, 'The number of participants must be 0 or more.'],
    ['NAMED_EXCEED_COUNT', 400, 'More people are named than took part. Raise the number or remove a name.'],
    ['OTHER_CLUSTER', 400, 'Only people in this cluster can be named.'],
    ['SPACE_ARCHIVED', 409, 'This space is archived. Restore it to record again.'],
    ['FIRST_NAME_REQUIRED', 400, 'Enter a first name.'],
    ['SEX_REQUIRED', 400, 'Choose their sex.'],
    ['BIRTHDATE_REQUIRED', 400, 'Enter a birthdate or an estimated age.'],
    ['BIRTHDATE_IMPLAUSIBLE', 400, 'Check the birthdate.'],
    ['BIRTH_TWO_WAYS', 400, 'Give a birthdate or an estimated age, not both.'],
    ['ADDRESS_REQUIRED', 400, 'Enter an address.'],
    ['CAUTION_WARNING_REQUIRED', 400, 'Enter a warning.'],
    ['CAUTION_TOO_LONG', 400, 'The warning can be 200 characters and the reason 1,000 at most.'],
    ['ITEM_VALUE_NOT_TAGGABLE', 400, 'An item sent to SRP takes one word: no spaces, no #, no punctuation at the end.'],
    ['COMMENT_TOO_LONG', 400, 'Comment too long for SRP.'],
    ['BEING_DELETED', 409, 'This activity is being deleted, so it can\'t be changed.'],
    ['ALREADY_SENDING', 409, 'Already sent to SRP, so it can\'t be taken back now. The − comes back shortly.'],
    ['HOUSEHOLD_CHANGE_PENDING', 409, "This household's last change hasn't reached SRP yet. Try the address again later."],
    ['CONTACT_EMPTY', 400, 'Each contact needs a name, phone or email.'],
    ['CONTACT_NAME_TOO_LONG', 400, 'A contact name is too long.'],
    ['CONTACT_VALUE_TOO_LONG', 400, 'A contact phone or email is too long.'],
    ['CONTACT_NOT_FOUND', 409, 'A contact was removed meanwhile. Close and open again.'],
    ['CLERK_USER_EXISTS', 409, 'This email already has a login. Link that login to the person instead of sending an invitation.'],
    ['AREA_AT_CLUSTER', 400, 'An Area sits at the cluster, not in a locality.'],
    ['PARENT_IS_AREA', 400, "An Area can't be a parent, and a nucleus with children can't become an Area."],
    ['HAS_INCLUDES', 409, 'It includes nuclei. Remove them first.'],
    ['INCLUDED_IN_AREA', 409, "It's in an Area at this locality. Remove it from that Area first."],
    ['AREA_NEEDS_PLACE', 400, 'Choose one of its nuclei or a locality.'],
    ['AREA_HOLDS_NO_ACTIVITIES', 400, 'Choose one of its nuclei.'],
    ['SOMETHING_NEW', 502, 'cluster-notebook GraphQL error: upstream: 3 groups in use'],
  ])('maps coded error %s to status %i with { error, code }', async (code, status, error) => {
    const res = clusterNotebookErrorResponse(new ClusterNotebookCodedError('cluster-notebook GraphQL error: upstream: 3 groups in use', code, 'upstream: 3 groups in use'));
    expect(res.status).toBe(status);
    expect(await res.json()).toEqual({ error, code });
  });

  // #547 (cluster-notebook #582): which phone SRP would refuse, by its place in the list that was sent.
  test('BAD_PHONE says what is allowed and passes on the phone\'s index', async () => {
    const res = clusterNotebookErrorResponse(new ClusterNotebookCodedError('m', 'BAD_PHONE', 'u', { field: 'phones', index: 1 }));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'Only digits, spaces, - ( ) and + are allowed.', code: 'BAD_PHONE', index: 1 });
  });

  test('MOVE_REFUSED counts the people from extensions.people', async () => {
    const err = new ClusterNotebookCodedError('m', 'MOVE_REFUSED', 'u', { people: [{ id: 'p1', code: 'FORBIDDEN' }, { id: 'p2', code: 'OTHER_CLUSTER' }] });
    const res = clusterNotebookErrorResponse(err);
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: "You can't move 2 of its members (another cluster, or no permission). Nothing changed.", code: 'MOVE_REFUSED' });
  });

  test.each(['SRP_IS_NEIGHBOURHOOD', 'ITEM_TAG_IN_USE', 'ITEM_BAD_NEW_OPTION', 'ITEM_NEW_OPTION_NOT_ALLOWED'])('%s shows the raw upstream text without the log prefix', async (code) => {
    const res = clusterNotebookErrorResponse(new ClusterNotebookCodedError('cluster-notebook GraphQL error: raw text', code, 'raw text'));
    expect((await res.json()).error).toBe('raw text');
  });

  test('CLERK_ERROR without a reason from Clerk keeps the plain text', async () => {
    const res = clusterNotebookErrorResponse(new ClusterNotebookCodedError('m', 'CLERK_ERROR', ''));
    expect(await res.json()).toEqual({ error: 'The sign-in service refused this. Try again later.', code: 'CLERK_ERROR' });
  });

  test('a route can word its own 403', async () => {
    const res = clusterNotebookErrorResponse(new ClusterNotebookForbiddenError('x'), { forbidden: 'Nope.' });
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: 'Nope.' });
  });

  test.each(['ALREADY_ARCHIVED', 'NOT_ARCHIVED', 'IN_SRP_NOT_YET', 'ARCHIVE_OPEN', 'MERGE_OPEN', 'PERSON_ARCHIVED'])(
    "archive refusal %s is a 409 in cluster-notebook's words unless a route rewords it", async code => {
      const res = clusterNotebookErrorResponse(new ClusterNotebookCodedError('m', code, 'Their words.'));
      expect(res.status).toBe(409);
      expect(await res.json()).toEqual({ error: 'Their words.', code });
    });

  test('fills {name} and keeps the code', async () => {
    const res = clusterNotebookErrorResponse(new ClusterNotebookCodedError('m', 'ALREADY_HAS_ACCESS', 'u'), { name: 'Ana Lopez' });
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'Ana Lopez already has access.', code: 'ALREADY_HAS_ACCESS' });
  });

  test('household messages use the name when given, "That person" otherwise', async () => {
    const err = () => new ClusterNotebookCodedError('m', 'NOT_IN_HOUSEHOLD', 'u');
    expect((await clusterNotebookErrorResponse(err(), { name: 'Test Person' }).json()).error).toBe("Test Person's family changed. The list has been refreshed; try again.");
    expect((await clusterNotebookErrorResponse(err()).json()).error).toBe("That person's family changed. The list has been refreshed; try again.");
  });

  test('inserts the name literally, even with $ patterns', async () => {
    const err = new ClusterNotebookCodedError('m', 'ALREADY_HAS_ACCESS', 'u');
    expect((await clusterNotebookErrorResponse(err, { name: 'A $& B' }).json()).error).toBe('A $& B already has access.');
  });

  test('leaves "{name}" in raw upstream messages alone', async () => {
    const raw = new ClusterNotebookCodedError('m', 'BAD_INPUT', '{name} is wrong');
    expect((await clusterNotebookErrorResponse(raw, { name: 'Ana' }).json()).error).toBe('{name} is wrong');
    const unmapped = new ClusterNotebookCodedError('{name} broke', 'SOMETHING_NEW', 'u');
    expect((await clusterNotebookErrorResponse(unmapped, { name: 'Ana' }).json()).error).toBe('{name} broke');
  });

  test('the accounts route rewords SELF_LOCKOUT; the global text stays elsewhere', async () => {
    const err = () => new ClusterNotebookCodedError('m', 'SELF_LOCKOUT', 'u');
    const res = clusterNotebookErrorResponse(err(), { messages: ACCOUNT_MESSAGES });
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: "You can't remove your own access.", code: 'SELF_LOCKOUT' });
    expect(await clusterNotebookErrorResponse(err()).json()).toEqual({ error: "You can't end your own last admin role here.", code: 'SELF_LOCKOUT' });
  });
});

describe('signInServiceText', () => {
  test.each([
    ['A duplicate invitation exists for this email', 'The sign-in service refused this: A duplicate invitation exists for this email.'],
    ['  Email address is invalid.  ', 'The sign-in service refused this: Email address is invalid.'],
    ['First line only.\nPOST /v1/invitations body', 'The sign-in service refused this: First line only.'],
  ])('shows Clerk\'s reason %j', (reason, shown) => {
    expect(signInServiceText(reason)).toBe(shown);
  });

  test.each([
    [''],
    ['   '],
    ['Invalid key sk_test_abc123'],
    ['Bearer abc is not valid'],
    ['See https://clerk.example/docs'],
    ['{"email_address":"x@example.org"}'],
    ['x'.repeat(201)],
  ])('falls back to "Try again later" for %j', reason => {
    expect(signInServiceText(reason)).toBe('The sign-in service refused this. Try again later.');
  });
});

describe('activity refusals from srp-client 0.8.2 (cluster-notebook #235)', () => {
  test("ending with a teacher gone, and missing details, show cluster-notebook's words", async () => {
    for (const code of ['END_WITH_TEACHER_NOT_CURRENT', 'PERSON_DETAILS_MISSING']) {
      const res = clusterNotebookErrorResponse(new ClusterNotebookCodedError('m', code, 'SRP needs sex.'));
      expect(res.status).toBe(409);
      expect(await res.json()).toEqual({ error: 'SRP needs sex.', code });
    }
  });
});

describe('an Assembly change SRP can’t take (#535; cluster-notebook #562)', () => {
  test('says why in plain words', async () => {
    for (const [code, text] of [
      ['ONE_OFFICE', 'Only one of the five offices a person.'],
      ['SRP_TAG_UNCLEAR', "Their SRP comment has an Assembly tag we can't read. Correct it in SRP first."],
    ]) {
      const r = clusterNotebookErrorResponse(new ClusterNotebookCodedError('m', code, 'u'));
      expect(r.status).toBe(409);
      expect((await r.json()).error).toBe(text);
    }
  });
});
