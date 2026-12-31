import { formatDate } from '@kalantar-bahai/activity-ui';
import type { PersonSummary, SrpDataWarning } from '@/lib/clusterNotebook';

// The Admin page's "SRP data to check" (#684 list 2, owner's Q310; cluster-notebook #820 part 2): values srp-client
// accepted but found odd on someone's SRP record. One row a person: the name, then a line for each oddity.

export function warningLine(w: SrpDataWarning): string {
  return `${w.where ? `${w.where}: ` : ''}${w.message} · ${formatDate(w.lastSeen.slice(0, 10))}`;
}

export function byPerson(list: SrpDataWarning[] | null): { person: PersonSummary; warnings: SrpDataWarning[] }[] {
  const rows = new Map<string, { person: PersonSummary; warnings: SrpDataWarning[] }>();
  for (const w of list ?? []) {
    const r = rows.get(w.person.id) ?? { person: w.person, warnings: [] };
    r.warnings.push(w);
    rows.set(w.person.id, r);
  }
  return [...rows.values()];
}
