import type { ArchiveAction, ArchiveEffects, PersonArchive, PersonDetails } from './clusterNotebook';
export type { ArchiveEffects };

// Archiving or unarchiving someone who is in SRP (#362, cluster-notebook #402): the words the app shows.
// Confirmed with cluster-notebook 2026-12-11:
// - archivePerson / unarchivePerson return a PENDING request for someone in SRP; PersonDetails.archive is the open
//   request, else the latest. archivedAt changes only when it is DONE.
// - Archive changes these at once, before the request runs: they leave their household, every role ends, and access
//   is removed (account, login, pending invitations). Unarchive changes nothing at once.
// - Steps, in order: archive HERE (done when filed), EDITS, HOUSEHOLD, ARCHIVE, LOCAL; unarchive UNARCHIVE, LOCAL.
//   PersonArchive.effects is what HERE did. The current step is the first
//   not done; while it waits, `message` says why. A stopped request is FAILED (no retry mutation: ask again).
// - `message` is written to be shown, except after SRP_REFUSED and ERROR, which end in technical detail.

// "a", "a and b", "a, b and c".
const listed = (parts: string[]) => parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;

const LATER = 'This can take a few minutes; you can close this.';

/** The Archive… confirm for someone in SRP: the question, what happens at once (null if nothing), and what follows. */
export function archiveInSrpConfirm(name: string, e: ArchiveEffects): { question: string; now: string | null; then: string } {
  const now = [
    e.household && 'they leave their household',
    e.roles === 1 ? 'their role ends' : e.roles > 1 ? 'their roles end' : '',
    e.login && 'their access to the app is removed',
  ].filter((p): p is string => Boolean(p));
  const activities = e.openActivities > 0
    ? ", and come off activities that haven't ended. Completed activities, grades and books stay in their history."
    : '.';
  return {
    question: `Archive ${name}?`,
    now: now.length ? `Now: ${listed(now)}.` : null,
    then: `Then: they're archived in SRP and then here${activities} ${LATER}`,
  };
}

/** The Unarchive… confirm for someone in SRP. */
export function unarchiveInSrpConfirm(name: string): [string, string] {
  return [`Unarchive ${name}?`,
    `They're unarchived in SRP and then here. Their access, roles, household and activities are not restored; add them back by hand. ${LATER}`];
}

export const archiveOpen = (a: PersonArchive | null | undefined): boolean =>
  !!a && (a.status === 'PENDING' || a.status === 'RUNNING' || a.status === 'WAITING');

/** The line at the top of Edit details while a request is under way or after it stopped; null otherwise. */
export function archiveStatusText(a: PersonArchive): string | null {
  const un = a.action === 'UNARCHIVE';
  if (archiveOpen(a)) return un ? 'Being unarchived in SRP…' : 'Being archived in SRP…';
  if (a.status === 'FAILED' || a.status === 'ABANDONED') return un ? 'Unarchiving stopped.' : 'Archiving stopped.';
  return null;
}

const STEPS: Record<ArchiveAction, Record<string, string>> = {
  ARCHIVE: {
    EDITS: 'Send their changes still waiting for SRP',
    HOUSEHOLD: 'SRP takes the household change',
    ARCHIVE: 'Archive in SRP',
    LOCAL: "Archive here, and take them off activities that haven't ended",
  },
  UNARCHIVE: { UNARCHIVE: 'Unarchive in SRP', LOCAL: 'Make them active here again' },
};

// The changes HERE made at once, as steps ("Leave their household") or as done ("they left their household").
function hereParts(e: ArchiveEffects, done: boolean): string[] {
  return [
    e.household && (done ? 'they left their household' : 'leave their household'),
    e.roles === 1 ? (done ? 'their role ended' : 'end their role') : e.roles > 1 ? (done ? 'their roles ended' : 'end their roles') : '',
    e.login && (done ? 'their access to the app was removed' : 'remove their access to the app'),
  ].filter((p): p is string => Boolean(p));
}
const capital = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

export function archiveStepText(a: PersonArchive, kind: string): string {
  if (a.action === 'ARCHIVE' && kind === 'HERE') {
    if (!a.effects) return 'Changes here: household, roles and access, where these applied';
    const parts = hereParts(a.effects, false);
    return parts.length ? capital(listed(parts)) : 'Nothing left to change here';
  }
  return STEPS[a.action]?.[kind] ?? kind;
}

/** The step the open request is on (the first not done), or -1. */
export const currentStep = (a: PersonArchive) => archiveOpen(a) ? a.steps.findIndex(s => !s.done) : -1;

/** Why a request stopped, as the person may read it. */
export function stopReason(a: PersonArchive): string {
  if (a.code === 'SRP_REFUSED') return 'SRP refused it.';
  if (a.code === 'ERROR') return 'Something went wrong.';
  return a.message?.trim() || "It didn't finish.";
}

/** After an archive stopped: what it changed at once (its effects) and that it stays; null for unarchive or nothing. */
export function alreadyDoneText(a: PersonArchive): string | null {
  if (a.action !== 'ARCHIVE') return null;
  if (!a.effects) {
    return 'What changed here when it was requested stays: leaving their household, ending their roles and removing their access, where these applied.';
  }
  const done = hereParts(a.effects, true);
  return done.length ? `Already done, and it stays: ${listed(done)}.` : null;
}

/** Whether archiving or unarchiving them goes through SRP (steps, progress) rather than finishing at once. */
export const throughSrp = (d: PersonDetails) => Boolean(d.individual.inSrp) || d.archivedIn === 'SRP';

/** What Edit details shows for archiving. Nothing at all unless canArchive: until archiving in SRP is switched on,
 * cluster-notebook makes it false for someone in SRP, so no button is offered that could only be refused. Takes
 * PersonDetails or an admin HiddenPerson, which carry the same fields. */
export function archiveView(d: { canArchive?: boolean; archive?: PersonArchive | null; archivedAt?: string | null }): 'none' | 'progress' | 'stopped' | 'offer' {
  if (!d.canArchive) return 'none';
  const a = d.archive;
  if (archiveOpen(a)) return 'progress';
  // Stopped, and nothing changed it since: an archive left them unarchived, an unarchive left them archived.
  if (a && (a.status === 'FAILED' || a.status === 'ABANDONED') && (a.action === 'ARCHIVE') === !d.archivedAt) return 'stopped';
  return 'offer';
}
