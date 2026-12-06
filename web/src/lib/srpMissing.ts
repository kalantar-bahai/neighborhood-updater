// The Admin page's "Possibly deleted in SRP" card (#319, owner's Q133): someone a read of SRP no longer listed and who
// wasn't found elsewhere in the cluster, with what links to them here, so an Administrator can decide to delete them.
import type { SrpMissingOutcome, SrpPersonMissing } from './clusterNotebook/admin';
import { sinceText } from './srpReads';

export type MissingRow = { id: string; name: string; place: string; seen: string; links: string[]; refusal: string | null };

// A refusal blocks both Delete and Moved out. Confirmed with cluster-notebook 2026-12-06: APP_USER also covers someone
// the records show making changes here (e.g. set a caution) without using the app.
const REFUSALS: Record<string, string> = { APP_USER: "Can't remove: this person uses the app or has made changes here." };

export function missingRow(p: SrpPersonMissing, now: Date): MissingRow {
  // sinceText says "just now" under an hour, which reads well after "first missing … ".
  const notIn = `first missing from a ${p.locality} read ${sinceText(p.missingSince, now)}`;
  const links = [
    ...(p.householdSize != null ? [`Household of ${p.householdSize}${p.householdContact ? ' (its contact)' : ''}`] : []),
    ...p.roles,
    ...(p.rosterEntries > 0 ? [`On ${p.rosterEntries} activity ${p.rosterEntries === 1 ? 'list' : 'lists'}`] : []),
    ...(p.hasLogin ? ['Has a login'] : []),
  ];
  return {
    id: p.individualId, name: p.name,
    place: [p.place, p.nucleus].filter(Boolean).join(' · '),
    seen: p.lastSeenAt ? `Last in SRP ${sinceText(p.lastSeenAt, now)} · ${notIn}` : notIn[0].toUpperCase() + notIn.slice(1),
    links: links.length ? links : ['Nothing here links to them.'],
    refusal: p.refusal ? REFUSALS[p.refusal] ?? "Can't remove this person here." : null,
  };
}

export function missingConfirm(name: string, outcome: SrpMissingOutcome): [string, string] {
  if (outcome === 'MOVED_OUT') {
    return [`Mark ${name} as moved out of the cluster?`,
      'They are removed from Nucleus Assistant with their roles and notes. Activity lists keep their name. If they move back into a locality we read, the next read adds them again from SRP, but roles and notes kept only here are not restored.'];
  }
  return [`Delete ${name}? This cannot be undone.`, 'They are removed from Nucleus Assistant. Activity lists keep their name.'];
}
