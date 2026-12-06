// How old a locality's activity lists (SRP rosters) are (#321). Rosters are read from SRP with each locality read, not
// live, and a read may skip them, so a list can be days old without anything saying so.
// Confirmed with cluster-notebook 2026-12-06 (their #312): rostersReadAt is when the latest read of that locality whose
// rosters part completed finished; null when that locality's rosters have never been read. A later read without
// rosters, or a failed or paused one, doesn't move it.
import { sinceText } from './srpReads';

export function activityListAsOf(rostersReadAt: string | null, now: Date): string {
  return rostersReadAt ? `Activity list as of ${sinceText(rostersReadAt, now)}` : 'Activity list not read from SRP yet';
}

// One line per locality of a person's activities, in the order they first appear.
export function personActivitiesAsOf(entries: { localityName: string | null; rostersReadAt: string | null }[], now: Date): string[] {
  const seen = new Map<string | null, string | null>();
  for (const e of entries) if (!seen.has(e.localityName)) seen.set(e.localityName, e.rostersReadAt);
  return [...seen].map(([locality, at]) => {
    const what = locality ? `${locality} activities` : 'Activities';
    return at ? `${what} as of ${sinceText(at, now)}` : `${what} not read from SRP yet`;
  });
}
