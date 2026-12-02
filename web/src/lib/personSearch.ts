import type { PersonMatch } from './clusterNotebook';
import { individualDisplayName } from './personName';

// Home's person search (#220): how many show first, and how many "More" shows.
export const PEOPLE_FIRST = 5;
export const PEOPLE_MORE = 50;

// One person found: their name, and their nucleus (a tap can open it) or "no nucleus".
export function personHit(m: PersonMatch): { id: string; name: string; where: string; nucleus: string | null } {
  return { id: m.individual.id, name: individualDisplayName(m.individual), where: m.homeNucleus?.name ?? 'no nucleus', nucleus: m.homeNucleus?.name ?? null };
}
