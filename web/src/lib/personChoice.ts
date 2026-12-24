import type { AgeCategory } from './clusterNotebook';
import { AGE_LABELS } from '@kalantar-bahai/activity-ui';

// One layout for every list that picks a person to move or add (owner, 2026-12-01, #201): the name with the age
// category, then the address (only where the user may see that person's details: the server leaves it null
// otherwise), else the current place. People with the same name can then be told apart.
// age is the bracketed part on its own, so PersonChoice can put the SRP dot right after the name (#371).
export function personChoiceLines(p: { name: string; ageCategory: AgeCategory | null; address: string | null; place: string | null }): { first: string; age: string | null; second: string | null } {
  const age = p.ageCategory ? AGE_LABELS[p.ageCategory] : null;
  const first = age ? `${p.name} (${age})` : p.name;
  const second = p.address?.trim() || p.place?.trim() || null;
  return { first, age, second };
}
