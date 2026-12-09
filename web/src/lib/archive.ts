import type { ArchivedIn } from './clusterNotebook';
import { formatDate } from './people';

// Archiving a person (owner's Q172 and Q174): the words the app shows. cluster-notebook's refusals are in
// clusterNotebook/archive.ts.

/** The Archive… confirm: a question and what archiving does (owner's Q172, Q174). */
export function archiveConfirm(name: string): [string, string] {
  return [`Archive ${name}?`,
    'They leave every list, search and count here. Their access to the app is removed and their roles here end. An Administrator or CSO can unarchive them.'];
}

/** The Unarchive… confirm: a question and what it does not restore. */
export function unarchiveConfirm(name: string): [string, string] {
  return [`Unarchive ${name}?`,
    'They come back into lists and searches. Their access, roles, household and activities are not restored; add them back by hand.'];
}

/** Shown on an archived person's page: when, and whether SRP has archived them too. */
export function archivedNote(archivedAt: string, archivedIn: ArchivedIn | null): string {
  const date = formatDate(archivedAt.slice(0, 10));
  return archivedIn === 'SRP' ? `Archived ${date}, here and in SRP.` : `Archived ${date}.`;
}

/** Said after an archive that finished with a note (cluster-notebook #396); null when there is nothing to say. */
export function archiveDoneNote(code: string | null): string | null {
  return code === 'LOGIN_NOT_DELETED'
    ? 'Archived. Their access is removed, but the sign-in service kept their login: delete it in the Clerk dashboard.'
    : null;
}

// The archive route's wording for each refusal, keyed by cluster-notebook's code. The route fills "{name}" with the
// name the page sent, or "This person", so a sentence may start with it.
// No HAS_LOGIN: archiving removes access and ends roles (owner's Q174, cluster-notebook #396).
export const ARCHIVE_MESSAGES: Partial<Record<string, string>> = {
  NOT_FOUND: 'Person not found.',
  ALREADY_ARCHIVED: '{name} is already archived.',
  NOT_ARCHIVED: "{name} isn't archived.",
  IN_SRP_NOT_YET: '{name} is in SRP. Archiving people SRP has comes later.',
  MAY_BE_IN_SRP: "{name} may already be in SRP from a change sent there, so they can't be archived yet. Try again later.",
  ON_ITS_WAY_TO_SRP: "{name} will be added to SRP by a change waiting to be sent, so they can't be archived yet. Try again later.",
  MERGE_OPEN: '{name} is part of a merge that is under way. Finish or stop it under Merge people first.',
  ARCHIVE_OPEN: '{name} is already being archived or unarchived.',
  CONTACT_MUST_STAY: "{name} is their family's contact. Make someone else the contact first.",
  // Confirmed with cluster-notebook 2026-12-08 (their #396): archiving removes access and ends roles.
  SELF_LOCKOUT: "You can't archive yourself.",
  CLERK_NOT_CONFIGURED: "The sign-in service isn't set up here, so access can't be removed. Nothing changed.",
};
