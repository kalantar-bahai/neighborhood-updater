import { NextResponse } from 'next/server';
import { ClusterNotebookCodedError, ClusterNotebookForbiddenError } from './clusterNotebook';
import { HAND_MADE_TEXT } from './srpReads';
import { ALREADY_SENDING_TEXT } from '@kalantar-bahai/activity-ui';

// Every route that calls into cluster-notebook (via clusterNotebook.ts's request())
// needs to catch its thrown errors and turn them into a clean JSON response --
// otherwise an uncaught exception reaches the client as an empty/unparseable body,
// which shows up as a raw "JSON.parse: unexpected end of data" crash instead of a
// real message (DetailView.tsx's save/delete handlers already expect `{ error }`
// on a non-ok response and render it cleanly; the gap was routes not producing it).
//
// cluster-notebook enforces per-user permissions server-side, so a write can be
// rejected there even when the app allowed it. Confirmed live 2026-09-24: a
// permission denial carries `extensions.code === 'FORBIDDEN'` (request() in
// clusterNotebook.ts turns that into a ClusterNotebookForbiddenError) -- that
// maps to a real 403 with our own message, not cluster-notebook's raw text
// (their message is "Not authenticated." even for a genuine permission denial,
// which would be a confusing thing to show a user). Everything else cluster-
// notebook throws maps to a generic 502 with the raw upstream message, unless it
// is a coded error (any other extensions.code): those go through the CODED_ERRORS
// table below for a status and user-facing text (a null message there means
// "show the raw upstream message").
// Neutral wording: CLERK_ERROR comes from invitations and from removing or restoring access alike.
const SIGN_IN_SERVICE_FAILED = 'The sign-in service refused this. Try again later.';
// Anything that could be a key, a token, a link or a request body is never shown: the plain fallback is used instead.
export const LOGIN_NOT_DELETED_TEXT = 'Access removed; delete the login in the Clerk dashboard.';
const NOT_SHOWN = /\b(?:sk|pk)_(?:test|live)_|bearer|authorization|secret|token|https?:\/\/|[{}[\]<>]/i;

/** A sign-in service (Clerk) failure as shown: its one-line reason when there is a safe one, otherwise "Try again later". */
export function signInServiceText(reason: string): string {
  const line = reason.trim().split('\n')[0].trim();
  if (!line || line.length > 200 || NOT_SHOWN.test(line)) return SIGN_IN_SERVICE_FAILED;
  return `The sign-in service refused this: ${line.replace(/\.?$/, '.')}`;
}

// Coded errors (extensions.code other than FORBIDDEN): status + user-facing text.
// A null message means "use the upstream message".
// `message` may also be a function of the upstream extensions (for text that needs a count) and the upstream message.
const CODED_ERRORS: Record<string, { status: number; message: string | null | ((extensions: Record<string, unknown>, upstreamMessage: string) => string) }> = {
  // An Assembly change (#535; its COMMENT_TOO_LONG is the item one below; confirmed with cluster-notebook 2026-12-20, their #562).
  ONE_OFFICE: { status: 409, message: 'Only one of the five offices a person.' },
  SRP_TAG_UNCLEAR: { status: 409, message: "Their SRP comment has an Assembly tag we can't read. Correct it in SRP first." },
  NAME_TAKEN: { status: 409, message: 'That name is already used by another nucleus.' },
  SRP_NAME_CLASH: { status: 409, message: 'That name is already used in this locality (in SRP or here).' },
  SRP_ACTION_PENDING: { status: 409, message: 'An SRP change for this nucleus is still pending. Try again once it finishes.' },
  SRP_ALREADY_LINKED: { status: 409, message: 'This nucleus is already in SRP.' },
  SRP_NOT_AT_LOCALITY: { status: 400, message: 'Choose a locality for this nucleus before sending it to SRP.' },
  SRP_NOT_NEIGHBORHOOD: { status: 400, message: 'Only Neighborhood nuclei can be sent to SRP.' },
  // Confirmed with cluster-notebook 2026-11-16: SRP_IS_NEIGHBOURHOOD (OU spelling) -- moving a nucleus that is in SRP; their message says to delete instead.
  SRP_IS_NEIGHBOURHOOD: { status: 409, message: null },
  // Confirmed with cluster-notebook 2026-11-18 (#39): SRP_IN_USE is gone (a home delete is queued and SRP's
  // live count decides); SRP_NOT_DEFAULT now means "not the home nucleus"; SRP_FN_HAS_NO_HOME is new.
  SRP_NOT_DEFAULT: { status: 409, message: "This nucleus isn't the home nucleus of its SRP neighbourhood, so it can't be changed in SRP from here." },
  SRP_FN_HAS_NO_HOME: { status: 409, message: 'This neighbourhood in SRP has no home nucleus. Ask an admin.' },
  // Confirmed with cluster-notebook 2026-11-19 (moveIndividuals whole-call refusals).
  LOCATION_NOT_FOUND: { status: 400, message: "That place doesn't exist any more. Reload and try again." },
  NOT_A_PLACE: { status: 400, message: 'People can only be moved to a locality or a neighbourhood in SRP.' },
  // Confirmed with cluster-notebook 2026-11-23: hideIndividual/unhideIndividual refuse a person who isn't at the nucleus.
  NOT_AT_NUCLEUS: { status: 409, message: "This person isn't connected to this nucleus." },
  // Confirmed with cluster-notebook 2026-11-24: endRole refuses the caller's own last role giving admin standing over a cluster.
  SELF_LOCKOUT: { status: 409, message: "You can't end your own last admin role here." },
  // Confirmed with cluster-notebook 2026-11-24: grantRole refuses a role it doesn't know, or a missing entityId (only Administrator needs none).
  UNKNOWN_ROLE: { status: 400, message: "That role can't be given here." },
  ENTITY_REQUIRED: { status: 400, message: 'Choose where the role applies.' },
  // Agreed with cluster-notebook 2026-12-19 (their #537): each of an Assembly's four offices has one holder.
  OFFICE_TAKEN: { status: 409, message: 'Someone else holds that office now. Reload to see who.' },
  // A locality's Nineteen Day Feast and Holy Days (their #537); the spaces route says why.
  REQUIRED_SPACE: { status: 409, message: null },
  // Confirmed with cluster-notebook 2026-11-24: NOT_FOUND for an unknown role id, person or place.
  NOT_FOUND: { status: 404, message: 'Not found.' },
  // Confirmed with cluster-notebook 2026-12-05 (#289): reads of SRP asked for from the Admin page (#311).
  READ_OPEN: { status: 409, message: 'A read of this locality is already waiting, running or paused.' },
  UNKNOWN_LOCALITY: { status: 400, message: "The worker doesn't read this locality." },
  // Confirmed with cluster-notebook 2026-12-18 (their #499, for #468). The reads route names the earlier part.
  EARLIER_PART_NEVER_READ: { status: 409, message: null },
  HAND_MADE_PLACES: { status: 409, message: HAND_MADE_TEXT },
  // Confirmed with cluster-notebook 2026-12-18 (their #504, for #476): not a cluster the worker reads.
  CLUSTER_NOT_SERVED: { status: 409, message: "Reads of SRP aren't set up for this cluster yet." },
  // A cluster read (#554) that would skip every locality.
  NOTHING_TO_READ: { status: 409, message: 'Nothing to read: every locality was skipped.' },
  NOT_PAUSED: { status: 409, message: "This read isn't paused any more. The list has been refreshed." },
  // Confirmed with cluster-notebook 2026-12-06 (their #310, for #319): resolveSrpPersonMissing's refusals.
  NOT_MISSING: { status: 409, message: "A newer SRP read found this person, so they weren't removed. The list has been refreshed." },
  APP_USER: { status: 409, message: "This person uses the app or has made changes here, so they can't be removed." },
  // Confirmed with cluster-notebook 2026-11-24: invitation errors. ALREADY_HAS_ACCESS's "{name}" is filled in by the route.
  EMAIL_IN_USE: { status: 409, message: 'This address belongs to someone else.' },
  ALREADY_HAS_ACCESS: { status: 409, message: '{name} already has access.' },
  INVITATION_PENDING: { status: 409, message: 'An invitation is already pending; resend it instead.' },
  NOT_PENDING: { status: 409, message: 'This invitation is no longer pending.' },
  // Confirmed with cluster-notebook (members of a nucleus).
  HAS_MEMBERS: { status: 409, message: 'This nucleus has members. Choose whether to move them in or end their memberships.' },
  MOVE_REFUSED: {
    status: 409,
    message: ext => `You can't move ${Array.isArray(ext.people) ? ext.people.length : 'some'} of its members (another cluster, or no permission). Nothing changed.`,
  },
  NEEDS_LOCALITY: { status: 400, message: 'Choose a locality first. A Neighborhood must be in a locality.' },
  MEMBER_ON_NEIGHBORHOOD: { status: 400, message: "A Neighborhood's people are its residents. Tick Resident instead." },
  // Confirmed with cluster-notebook 2026-11-27 (owner's rules): a parent can't be the nucleus or one of its descendants,
  // and must be in the same cluster (also refused: moving a nucleus to another cluster while it has a parent or
  // children in this one).
  PARENT_CYCLE: { status: 400, message: "A nucleus can't be its own parent, or be placed under one of its own children (or their children)." },
  PARENT_OTHER_CLUSTER: { status: 400, message: 'A parent nucleus must be in the same cluster.' },
  // Confirmed with cluster-notebook 2026-11-27: household edits. Refusals are 409s because the app's list was stale
  // (it re-reads after any of them); CONTACT_MUST_STAY and DIFFERENT_PLACE are rules the person can act on.
  CONTACT_MUST_STAY: { status: 409, message: "{name} is their family's contact. Make someone else the contact first." },
  ALREADY_IN_HOUSEHOLD: { status: 409, message: "{name}'s family changed. The list has been refreshed; try again." },
  NOT_IN_HOUSEHOLD: { status: 409, message: "{name}'s family changed. The list has been refreshed; try again." },
  NOT_A_MEMBER: { status: 409, message: "{name} isn't in this family any more. The list has been refreshed." },
  DIFFERENT_PLACE: { status: 409, message: '{name} lives somewhere else. Move them here first (People card).' },
  HOUSEHOLD_NOT_FOUND: { status: 409, message: 'That family or person no longer exists. The list has been refreshed.' },
  INDIVIDUAL_NOT_FOUND: { status: 409, message: 'That family or person no longer exists. The list has been refreshed.' },
  // Confirmed with cluster-notebook 2026-11-27 (their #60): a new parent needs edit rights on it, since its contacts and
  // accompaniers gain access to the child. Re-setting or clearing the parent needs none.
  PARENT_FORBIDDEN: { status: 403, message: "You can't put a nucleus under one you can't edit." },
  // Confirmed with cluster-notebook 2026-11-27 (#66): participation spaces and records. NAME_TAKEN and
  // INDIVIDUAL_NOT_FOUND also apply here; the participation routes reword them with `messages`.
  NUCLEUS_NOT_FOUND: { status: 404, message: 'Nucleus not found.' },
  SPACE_NOT_FOUND: { status: 404, message: "That space wasn't found. It may have been removed." },
  RECORD_NOT_FOUND: { status: 404, message: "That record wasn't found. It may have been removed." },
  UNKNOWN_KIND: { status: 400, message: 'Choose a kind from the list.' },
  BAD_COUNT: { status: 400, message: 'The number of participants must be 0 or more.' },
  NAMED_EXCEED_COUNT: { status: 400, message: 'More people are named than took part. Raise the number or remove a name.' },
  OTHER_CLUSTER: { status: 400, message: 'Only people in this cluster can be named.' },
  SPACE_ARCHIVED: { status: 409, message: 'This space is archived. Restore it to record again.' },
  BAD_INPUT: { status: 400, message: null },
  // Confirmed with cluster-notebook 2026-11-24: CLERK_ERROR's message is Clerk's own reason (its long_message), e.g. a
  // duplicate invitation, so it is shown: retrying won't fix those. See signInServiceText.
  CLERK_ERROR: { status: 502, message: (_, reason) => signInServiceText(reason) },
  // Confirmed with cluster-notebook 2026-11-29 (their #148): invite or resend to an email that already has a login.
  // Confirmed with cluster-notebook 2026-12-01 (their #161): an Area only at the Cluster.
  AREA_AT_CLUSTER: { status: 400, message: 'An Area sits at the cluster, not in a locality.' },
  CLERK_USER_EXISTS: { status: 409, message: 'This email already has a login. Link that login to the person instead of sending an invitation.' },
  // Confirmed with cluster-notebook 2026-12-03 (their #219): linking an activity to a nucleus (Admin page). NOT_FOUND
  // also covers an unknown activity or an unknown or archived nucleus.
  ACTIVITY_LINKED_BY_SRP: { status: 409, message: 'SRP already places this activity on a nucleus, so it needs no link here.' },
  NUCLEUS_OTHER_CLUSTER: { status: 400, message: 'That nucleus is in another cluster.' },
  NOT_LINKED_HERE: { status: 409, message: "This activity wasn't linked here, so there's no link to undo." },
  // Confirmed with cluster-notebook 2026-12-03 (their #225): guided changes to an activity. The app words
  // PERSON_NOT_IN_SRP with the person's name itself (coordinator, 2026-12-03); FORBIDDEN and NOT_FOUND as elsewhere.
  PERSON_NOT_IN_SRP: { status: 409, message: "{name} isn't in SRP yet, so they can't be added here yet." },
  ACTIVITY_NOT_IN_SRP: { status: 409, message: "This activity isn't in SRP yet. Try again once it is." },
  NOT_WRITABLE: { status: 403, message: "This activity can't be changed from here." },
  ACTIVITY_COMPLETED: { status: 409, message: "This activity has ended, so it can't be changed." },
  NO_CURRENT_ITEM: { status: 409, message: "Nothing is being studied now, so there's nothing to complete." },
  NO_NEXT_FOR_STUDY_CIRCLE: { status: 400, message: 'A study circle ends when its book is completed.' },
  UNKNOWN_STUDY_ITEM: { status: 400, message: 'Choose a grade, text or book from the list.' },
  BAD_DATE: { status: 400, message: 'Check the date.' },
  // Another change to this activity (a completion or suspension) is still on its way to SRP; cluster-notebook's words.
  CHANGE_PENDING: { status: 409, message: null },
  // A kind of change not yet sent to SRP, for someone who doesn't administer the cluster (cluster-notebook #234).
  NOT_YET_AVAILABLE: { status: 409, message: null },
  // srp-client 0.8.2 (cluster-notebook #235), cluster-notebook's words: ending or suspending a class whose teacher has
  // left, and a new person SRP needs more details for (the app links to their edit screen).
  END_WITH_TEACHER_NOT_CURRENT: { status: 409, message: null },
  PERSON_DETAILS_MISSING: { status: 409, message: null },
  // cluster-notebook #241/#242: someone new may already be in SRP (coordinator wording, #280).
  POSSIBLE_DUPLICATE: { status: 409, message: "Someone with the same name is already in SRP. Check it isn't the same person." },
  NOT_ON_ITEM: { status: 409, message: "That person wasn't part of this grade." },
  // Confirmed with cluster-notebook 2026-12-29 (#635): a waiting add is cancelled only while untried; once it is on its
  // way, the real entry (with its own "−") follows at the re-read.
  // Confirmed with cluster-notebook 2026-12-29 (#763, for #637): any change to an activity whose delete waits.
  BEING_DELETED: { status: 409, message: "This activity is being deleted, so it can't be changed." },
  ALREADY_ASKED: { status: 409, message: null },
  ALREADY_SENDING: { status: 409, message: ALREADY_SENDING_TEXT },
  // Confirmed with cluster-notebook 2026-12-30 (#767, for #647): refusals of a finished activity's changes, an activity's
  // dates and a completed item's. The route words them with activity-ui's ACTIVITY_EDIT_REFUSALS.
  ALREADY_ON_ACTIVITY: { status: 409, message: null },
  NOT_ON_ACTIVITY: { status: 409, message: null },
  NO_SUCH_ITEM: { status: 400, message: null },
  NO_CHANGE: { status: 409, message: null },
  ACTIVITY_NOT_COMPLETED: { status: 409, message: null },
  NO_CURRENT_MARK: { status: 400, message: null },
  SC_TUTOR_CURRENT_HELD: { status: 409, message: null },
  START_AFTER_ITEM: { status: 400, message: null },
  END_BEFORE_ITEM: { status: 400, message: null },
  ITEM_OUTSIDE_ACTIVITY: { status: 400, message: null },
  CIRCLE_BOOK_DATES: { status: 400, message: null },
  ITEM_NOT_ALL_COMPLETED: { status: 409, message: null },
  // Confirmed with cluster-notebook 2026-12-03 (their #249): Remove access deletes the login in Clerk, so restoreAccess
  // refuses a removed person with INVITE_AGAIN. LOGIN_NOT_DELETED means access IS removed but Clerk kept the login;
  // the accounts route turns it into a warning (removeAccessReply), so this entry is only a fallback.
  INVITE_AGAIN: { status: 409, message: 'Their login was deleted. Invite them again.' },
  LOGIN_NOT_DELETED: { status: 502, message: LOGIN_NOT_DELETED_TEXT },
  // Confirmed with cluster-notebook 2026-12-04 (their #251): deletePerson's refusals. The delete route words them
  // (DELETE_PERSON_MESSAGES in admin.ts); anywhere else cluster-notebook's own text is shown.
  IN_SRP: { status: 409, message: null },
  MAY_BE_IN_SRP: { status: 409, message: null },
  ON_ITS_WAY_TO_SRP: { status: 409, message: null },
  HAS_LOGIN: { status: 409, message: null },
  HOUSEHOLD_MEMBERS: { status: 409, message: null },
  ON_A_ROSTER: { status: 409, message: null },
  // cluster-notebook #485: delete and archive refuse someone named in an activity change waiting for SRP.
  ACTIVITY_CHANGE_WAITING: { status: 409, message: null },
  IN_USE: { status: 409, message: null },
  CLERK_NOT_CONFIGURED: { status: 503, message: "Invitations aren't set up yet." },
  // Confirmed with cluster-notebook 2026-11-29 (person edit, their #140): why a save of a person's details is refused.
  // NOT_FOUND and FORBIDDEN are reworded by the person-details route.
  FIRST_NAME_REQUIRED: { status: 400, message: 'Enter a first name.' },
  // Notes on people (Q194; confirmed with cluster-notebook 2026-12-12).
  NOTE_EMPTY: { status: 400, message: 'Type a note first.' },
  NOTE_TOO_LONG: { status: 400, message: 'At most 2000 characters.' },
  SEX_REQUIRED: { status: 400, message: 'Choose their sex.' },
  BIRTHDATE_REQUIRED: { status: 400, message: 'Enter a birthdate or an estimated age.' },
  BIRTHDATE_IMPLAUSIBLE: { status: 400, message: 'Check the birthdate.' },
  BIRTH_TWO_WAYS: { status: 400, message: 'Give a birthdate or an estimated age, not both.' },
  ADDRESS_REQUIRED: { status: 400, message: 'Enter an address.' },
  HOUSEHOLD_CHANGE_PENDING: { status: 409, message: "This household's last change hasn't reached SRP yet. Try the address again later." },
  // Confirmed with cluster-notebook 2026-12-02 (their #183): address merges and locations.
  ADDRESS_NOT_RECOGNISED: { status: 400, message: 'This address needs a house number or a building name.' },
  BAD_LOCATION: { status: 400, message: "That location can't be used. Try again." },
  ADDRESS_NAME_REQUIRED: { status: 400, message: 'Enter both names.' },
  ADDRESS_MERGE_SAME: { status: 409, message: 'Those are already the same name.' },
  // Confirmed with cluster-notebook 2026-12-02 (their #177): comment items in a save. ITEM_NOT_EDITABLE refuses the whole
  // save (the item's rules changed while the screen was open).
  ITEM_NOT_EDITABLE: { status: 409, message: "One of these items can't be changed now. Close and open again." },
  ITEM_BAD_VALUE: { status: 400, message: "One of these items has a value it can't take." },
  ITEM_VALUE_TOO_LONG: { status: 400, message: 'An item can be 200 characters at most.' },
  // Confirmed with cluster-notebook 2026-12-02 (their #188): items written into SRP's comment. Wording with the owner.
  ITEM_VALUE_NOT_TAGGABLE: { status: 400, message: 'An item sent to SRP takes one word: no spaces, no #, no punctuation at the end.' },
  COMMENT_TOO_LONG: { status: 400, message: 'Comment too long for SRP.' },
  // Confirmed with cluster-notebook 2026-12-02 (their #177): item definitions (Admin page).
  ITEM_NAME_REQUIRED: { status: 400, message: 'Enter a name.' },
  ITEM_NAME_TOO_LONG: { status: 400, message: 'The name can be 80 characters at most.' },
  ITEM_NAME_IN_USE: { status: 409, message: 'Another item already has this name.' },
  ITEM_BAD_OPTIONS: { status: 400, message: 'Check the options.' },
  ITEM_BAD_PLACE: { status: 400, message: "One of the places isn't in this cluster any more." },
  ITEM_BAD_TAG: { status: 400, message: 'Check the SRP tags.' },
  KIND_IN_USE: { status: 409, message: "The kind can't change once people have values." },
  OPTION_IN_USE: { status: 409, message: 'An option people have chosen can only be renamed.' },
  // Confirmed with cluster-notebook 2026-12-02 (stage 3): why a save of a person's contacts is refused.
  CONTACT_EMPTY: { status: 400, message: 'Each contact needs a name, phone or email.' },
  CONTACT_NAME_TOO_LONG: { status: 400, message: 'A contact name is too long.' },
  CONTACT_VALUE_TOO_LONG: { status: 400, message: 'A contact phone or email is too long.' },
  CONTACT_NOT_FOUND: { status: 409, message: 'A contact was removed meanwhile. Close and open again.' },
  // Confirmed with cluster-notebook 2026-12-02 (their #190): cautions.
  CAUTION_WARNING_REQUIRED: { status: 400, message: 'Enter a warning.' },
  CAUTION_TOO_LONG: { status: 400, message: 'The warning can be 200 characters and the reason 1,000 at most.' },
  // Confirmed with cluster-notebook 2026-12-02 (their #211): shown as they word them. ITEM_TAG_IN_USE names the item
  // that has the tag ("That tag is already used by Race."); the other two refuse a new option typed in a tag picker.
  ITEM_TAG_IN_USE: { status: 409, message: null },
  ITEM_BAD_NEW_OPTION: { status: 400, message: null },
  ITEM_NEW_OPTION_NOT_ALLOWED: { status: 409, message: null },
  // Confirmed with cluster-notebook 2026-12-06 (their #333): a merge's roster move can't be cancelled on its own.
  // Confirmed with cluster-notebook 2026-12-08 (their #392, archive part A): archive and unarchive refusals, and the merge
  // blockers they add. The archive route words them (ARCHIVE_MESSAGES in archive.ts); elsewhere cluster-notebook's text.
  ALREADY_ARCHIVED: { status: 409, message: null },
  NOT_ARCHIVED: { status: 409, message: null },
  IN_SRP_NOT_YET: { status: 409, message: null },
  ARCHIVE_OPEN: { status: 409, message: null },
  MERGE_OPEN: { status: 409, message: null },
  PERSON_ARCHIVED: { status: 409, message: null },
  // Confirmed with cluster-notebook 2026-12-21 (their #582, PR #589, for #547): a new or changed phone SRP would refuse.
  // `index` (passed on) is its place in the phones that were sent.
  BAD_PHONE: { status: 400, message: 'Only digits, spaces, - ( ) and + are allowed.' },
  // Confirmed with cluster-notebook 2026-12-22 (their #595, PR #597, for #550): an Area includes nuclei, never parents
  // them. The Area includes route names the nucleus for the first three (extensions.nucleusId).
  AREA_IN_AREA: { status: 409, message: "An Area can't include an Area, or a nucleus with an Area below it." },
  NOT_IN_AREA_PLACE: { status: 409, message: "What an Area includes must be in its locality. Remove it there first." },
  NOT_AN_AREA: { status: 409, message: "This nucleus isn't an Area any more. Reload." },
  // Confirmed with cluster-notebook 2026-12-28 (their #742, PR #743, for #626): refusals of a locality an Area includes.
  AREA_IN_LOCALITY: { status: 409, message: 'Only a cluster Area can include a locality.' },
  NOT_A_LOCALITY: { status: 409, message: "That isn't a locality any more. Reload." },
  PARENT_IS_AREA: { status: 400, message: "An Area can't be a parent, and a nucleus with children can't become an Area." },
  HAS_INCLUDES: { status: 409, message: 'It includes nuclei. Remove them first.' },
  INCLUDED_IN_AREA: { status: 409, message: "It's in an Area at this locality. Remove it from that Area first." },
  AREA_NEEDS_PLACE: { status: 400, message: 'Choose one of its nuclei or a locality.' },
  AREA_HOLDS_NO_ACTIVITIES: { status: 400, message: 'Choose one of its nuclei.' },
  PART_OF_MERGE: { status: 409, message: 'This change is part of a merge. Stop the merge under Merge people on the Admin page instead.' },
};

// Options let a route word its own 403 (`forbidden`), fill the "{name}" placeholder (`name`; "That person" when absent),
// and reword a coded error where the global text would be wrong (`messages`, keyed by code; status and code stay).
export function clusterNotebookErrorResponse(
  e: unknown, opts: { forbidden?: string; name?: string; messages?: Partial<Record<string, string>> } = {},
): NextResponse {
  if (e instanceof ClusterNotebookForbiddenError) {
    return NextResponse.json({ error: opts.forbidden ?? "You don't have permission to make this change." }, { status: 403 });
  }
  const message = e instanceof Error ? e.message : 'Unexpected error contacting cluster-notebook';
  // Log the cause too: Node's fetch reports every connection problem as a bare
  // "fetch failed", and only `cause` says which (ECONNREFUSED host:port, ENOTFOUND, ...).
  console.error('cluster-notebook call failed:', message, e instanceof Error && e.cause ? e.cause : '');
  if (e instanceof ClusterNotebookCodedError) {
    const mapped = CODED_ERRORS[e.code];
    const mappedText = typeof mapped?.message === 'function' ? mapped.message(e.extensions, e.upstreamMessage) : mapped?.message;
    // "{name}" is filled only in text from this file (the table or a route's own `messages`), never in raw upstream text.
    const name = opts.name ?? 'That person';
    const fill = (s: string) => s.replaceAll('{name}', () => name);
    const own = opts.messages?.[e.code] ?? mappedText;
    const text = own != null ? fill(own) : mapped ? e.upstreamMessage : message;
    return NextResponse.json(
      { error: text, code: e.code, ...(typeof e.extensions.index === 'number' ? { index: e.extensions.index } : {}) },
      { status: mapped?.status ?? 502 },
    );
  }
  return NextResponse.json({ error: message }, { status: 502 });
}
