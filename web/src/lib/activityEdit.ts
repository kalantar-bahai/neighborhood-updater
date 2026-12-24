// The guided changes to an activity (#259, steps 2+3): what each step offers and checks, independent of how
// cluster-notebook takes the change. Owner-approved mockup, coordinator 2026-12-03: everyone who took part in the
// item is listed when completing it, those no longer coming unticked; the next item defaults to the one after.
import type { Activity, ActivityChange, ActivityChangeKind, ActivityTypeCode, Roster } from './clusterNotebook/activities';
import { facilitatorWords, personName } from './activityView';
import { formatDate } from './people';

// Someone on an item's roster: `current` false once they stopped coming (they stay in its history). `id` is null for
// someone SRP lists whom we hold no record of (owner, Q62).
export type ItemPerson = { id: string | null; name: string; current: boolean };

const keyOf = (p: ItemPerson) => p.id ?? `srp:${p.name}`;

// A roster as the steps take it. Only current false means someone stopped coming; null (not said) counts as current.
export function itemPeople(r: Roster): ItemPerson[] {
  return r.people.map(p => ({ id: p.individualId, name: personName(p) || 'Someone', current: p.current !== false }));
}

// A local YYYY-MM-DD: the completion date defaults to the user's today, not UTC's.
export function localToday(now: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function dayAfter(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

// Step 3's start date. Coordinator 2026-12-03: the day after completion, unless that is in the future (cluster-notebook
// refuses a future start); then the completion date itself.
export function defaultNextStart(completedOn: string, today: string): string {
  const next = dayAfter(completedOn);
  return next <= today ? next : completedOn;
}

// Step 2 (and correcting a completed item): who completed it. Coordinator 2026-12-03, with cluster-notebook: never look
// as if we decided someone's completion. Only people with a record here can be ticked; someone SRP lists whom we hold
// no record of is shown read only, as SRP records them (completed unless changed in SRP).
export type CompletionChoice = { key: string; name: string; done: boolean; note: string; readOnly: boolean };

export function completionChoices(people: ItemPerson[]): CompletionChoice[] {
  return people.map(p => p.id === null
    ? { key: keyOf(p), name: p.name, done: true, note: 'recorded as completed; change it in SRP', readOnly: true }
    : { key: keyOf(p), name: p.name, done: p.current, note: p.current ? '' : 'no longer coming', readOnly: false });
}

// People the user can't see: SRP records them as completed (anyone not marked keeps SRP's default).
export function hiddenCompletionLine(n: number): string | null {
  if (n <= 0) return null;
  return `and ${n} ${n === 1 ? 'other' : 'others'} you can't see (recorded as completed)`;
}

// Step 3: who carries on into the next item.
export function continuingChoices(people: ItemPerson[]): { key: string; name: string; on: boolean }[] {
  return people.filter(p => p.current).map(p => ({ key: keyOf(p), name: p.name, on: true }));
}

// Step 3: "Next, studying". `items` in their order (grades, texts or books); any may be picked (JY texts go in any
// order, and a grade may be repeated or skipped). The default is the one after `currentId`, or the last again.
export function nextItemChoices(items: { id: string; name: string }[], currentId: string | null): { options: { id: string; label: string }[]; defaultId: string | null } {
  const options = items.map(i => ({ id: i.id, label: i.id === currentId ? `${i.name} (again)` : i.name }));
  const at = items.findIndex(i => i.id === currentId);
  const next = at < 0 ? items[0] : items[Math.min(at + 1, items.length - 1)];
  return { options, defaultId: next?.id ?? null };
}

export function validateCompletion({ completedOn, today, nextStart }: { completedOn: string; today: string; nextStart?: string }): string | null {
  if (!completedOn) return 'Enter the date it was completed.';
  if (completedOn > today) return "The date can't be in the future.";
  if (nextStart === undefined) return null;
  if (!nextStart) return 'Enter the starting date.';
  if (nextStart < completedOn) return 'The next one starts on or after the day this one was completed.';
  return null;
}

// What the "Sending to SRP" banner says after completing an item: what follows it, or that the class ended.
export function completeSummary(item: string, next: { next: string; again: boolean; start: string } | null): string {
  if (!next) return `${item} completed; the class ended`;
  return `${item} completed; ${next.next}${next.again ? ' again' : ''} from ${formatDate(next.start)}`;
}

export function removeLabel(name: string, role: 'facilitator' | 'participant', code: ActivityTypeCode | null | undefined): string {
  return `Remove ${name} (no longer ${role === 'facilitator' ? facilitatorWords(code).doing : 'attending'})`;
}

// What the page says about a change, as an outcome only (owner 2026-12-03, #270): nothing while it waits for SRP (the
// page already shows it), and for a refused or failed one, worded like a refused person move, the reason and that it was
// undone (the page is back as it was). It stays until dismissed.
export function changeBanner(c: ActivityChange): { text: string; action: 'dismiss'; tone: 'error' } | null {
  const what = `“${c.summary}”`;
  // A merge's roster move: nothing changed on our roster, and the merge records the stop itself (cluster-notebook #331).
  if (c.kind === 'MERGE_MOVE' && (c.status === 'REFUSED' || c.status === 'FAILED')) {
    const head = c.status === 'REFUSED' ? `SRP refused ${what}${c.message ? `: ${c.message}` : ''}.` : `${what} couldn't be sent to SRP.`;
    return { text: `${head} This is part of a merge: see Merge people on the Admin page.`, action: 'dismiss', tone: 'error' };
  }
  if (c.status === 'REFUSED') {
    // SRP had another grade in progress when a completion or suspension was sent; nothing was sent.
    if (c.code === 'SRP_CHANGED') {
      return { text: `SRP changed since this page was loaded, so ${what} wasn't sent${c.message ? `: ${c.message}` : ''}. Reload the page to see what SRP has now.`, action: 'dismiss', tone: 'error' };
    }
    return { text: `SRP refused ${what}${c.message ? `: ${c.message}` : ''}. It was undone.`, action: 'dismiss', tone: 'error' };
  }
  if (c.status === 'FAILED') {
    // A create or completion that may have reached SRP without an answer; cluster-notebook never retries it.
    if (c.code === 'OUTCOME_UNKNOWN') {
      return { text: `SRP didn't answer, so ${what} may or may not be in SRP. Check SRP before trying again.${c.message ? ` (${c.message})` : ''}`, action: 'dismiss', tone: 'error' };
    }
    return { text: `${what} couldn't be sent to SRP. It was undone.`, action: 'dismiss', tone: 'error' };
  }
  return null;
}

// Step 3: people the user can't see carry on into the next item (coordinator 2026-12-03, as SRP itself does).
export function hiddenContinuingLine(n: number): string | null {
  if (n <= 0) return null;
  return n === 1 ? "and 1 other you can't see (continues)" : `and ${n} others you can't see (continue)`;
}

// Which guided changes the activity page offers. Coordinator 2026-12-03: only kinds cluster-notebook says this caller
// may ask for (Activity.changeKinds: the kinds SRP is sent, or all for an administrator of its cluster), so nothing
// waits for days to go to SRP at once. An ended activity can still have its completed grades corrected. While a
// completion or suspension waits for SRP, cluster-notebook takes nothing else (CHANGE_PENDING) but corrections.
export function allowedActions(a: Pick<Activity, 'completed' | 'currentStudyItem' | 'pendingChanges' | 'changeKinds'>): {
  add: boolean; remove: boolean; complete: boolean; suspend: boolean; correct: boolean;
} {
  const may = (k: ActivityChangeKind) => a.changeKinds.includes(k);
  const ending = a.pendingChanges.some(c => (c.kind === 'COMPLETE' || c.kind === 'SUSPEND') && (c.status === 'PENDING' || c.status === 'SENDING'));
  const open = !a.completed && !ending;
  return {
    add: open && may('ADD_PERSON'),
    remove: open && may('REMOVE_PERSON'),
    complete: open && !!a.currentStudyItem?.name && may('COMPLETE'),
    suspend: open && !!a.currentStudyItem?.name && may('SUSPEND'),
    correct: may('CORRECT'),
  };
}
