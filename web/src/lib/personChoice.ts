import type { AgeCategory } from './clusterNotebook';
import { AGE_LABELS } from './people';

// One layout for every list that picks a person to move or add (owner, 2026-12-01, #201): the name with the age
// category, then the address (only where the user may see that person's details: the server leaves it null
// otherwise), else the current place. People with the same name can then be told apart.
export function personChoiceLines(p: { name: string; ageCategory: AgeCategory | null; address: string | null; place: string | null }): { first: string; second: string | null } {
  const first = p.ageCategory ? `${p.name} (${AGE_LABELS[p.ageCategory]})` : p.name;
  const second = p.address?.trim() || p.place?.trim() || null;
  return { first, second };
}
