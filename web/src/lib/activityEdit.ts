// The guided changes to an activity (#259, steps 2+3): what each step offers and checks, independent of how
// cluster-notebook takes the change. Owner-approved mockup, coordinator 2026-12-03: everyone who took part in the
// item is listed when completing it, those no longer coming unticked; the next item defaults to the one after.
import { formatDate } from './people';

// Someone on an item's roster: `current` false once they stopped coming (they stay in its history). `id` is null for
// someone SRP lists whom we hold no record of (owner, Q62).
export type ItemPerson = { id: string | null; name: string; current: boolean };

const keyOf = (p: ItemPerson) => p.id ?? `srp:${p.name}`;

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

// Step 2: who completed it.
export function completionChoices(people: ItemPerson[]): { key: string; name: string; done: boolean; note: string }[] {
  return people.map(p => ({ key: keyOf(p), name: p.name, done: p.current, note: p.current ? '' : 'no longer coming' }));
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

export function removeLabel(name: string, role: 'teacher' | 'participant'): string {
  return `Remove ${name} (no longer ${role === 'teacher' ? 'teaching' : 'attending'})`;
}
