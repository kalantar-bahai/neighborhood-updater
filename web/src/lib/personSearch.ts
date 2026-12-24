import type { PersonMatch } from './clusterNotebook';
import { individualDisplayName } from '@kalantar-bahai/activity-ui';

// Home's person search (#220): how many show first, and how many "More" shows.
export const PEOPLE_FIRST = 5;
export const PEOPLE_MORE = 50;

// One person found: their name, their nucleus (a tap can open it) or "no nucleus", and whether they're archived (only
// found with "Include archived", owner's Q174).
export function personHit(m: PersonMatch): { id: string; name: string; where: string; nucleus: string | null; archived: boolean; inSrp: boolean } {
  return { id: m.individual.id, name: individualDisplayName(m.individual), where: m.homeNucleus?.name ?? 'no nucleus', nucleus: m.homeNucleus?.name ?? null,
    archived: Boolean(m.individual.archivedAt), inSrp: m.individual.inSrp };
}
