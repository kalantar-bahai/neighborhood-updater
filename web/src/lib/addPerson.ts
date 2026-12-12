import type { PersonForm } from './personEdit';

// Q195 (owner: yes, 2026-12-12): "Add “name”…" opens Add person with what was typed: the first word in First name, the
// rest in Family name; both can be changed.
export function splitStartName(typed: string): { firstName: string; familyName: string } {
  const [first = '', ...rest] = typed.trim().split(/\s+/).filter(Boolean);
  return { firstName: first, familyName: rest.join(' ') };
}

// A class, group or study circle still needs what SRP needs before they can be added (as NewPersonForm asked): a family
// name, female or male, a birthdate or an age, and a place (a neighborhood, which has a locality). Each missing one.
export type SrpNeed = 'familyName' | 'sex' | 'age' | 'neighborhood';
export function srpMissing(f: Pick<PersonForm, 'familyName' | 'sex' | 'ageMode' | 'birthdate' | 'estAge'>, neighborhood: string): Partial<Record<SrpNeed, string>> {
  const out: Partial<Record<SrpNeed, string>> = {};
  if (!f.familyName.trim()) out.familyName = 'Enter a family name';
  if (!f.sex) out.sex = 'Choose one';
  if (!(f.ageMode === 'birthdate' ? f.birthdate : f.estAge.trim())) out.age = 'Enter a birthdate or an age';
  if (!neighborhood) out.neighborhood = 'Choose a neighborhood';
  return out;
}

// In the SRP-required mode a locality can be chosen too, under the neighborhoods (coordinator 2026-12-12, as
// NewPersonForm allowed): its drop-down value carries its Location.id, and the save sends it as such.
const LOCALITY = 'locality:';
export const localityValue = (id: string) => `${LOCALITY}${id}`;
export function placeOf(value: string | null): { moveToNucleus?: string; moveToLocation?: string } {
  if (!value) return {};
  return value.startsWith(LOCALITY) ? { moveToLocation: value.slice(LOCALITY.length) } : { moveToNucleus: value };
}

// The starting neighborhood (the page's nucleus) stays chosen from the start. It is dropped only when the loaded
// choices really lack it (a page that isn't a neighborhood); while they load, or if they failed, it stays and the
// server decides (coordinator's review of #412). Any other pick is the user's own and is kept.
export function keepStart(chosen: string | null, start: string | null, choices: string[] | null | 'failed'): string | null {
  if (!chosen || chosen !== start || !Array.isArray(choices)) return chosen;
  return choices.includes(chosen) ? chosen : null;
}

// Save waits for the Neighborhood choices only while they are being read (editingHood) for a starting neighborhood.
export function holdSave(editingHood: boolean, start: string | null, choices: string[] | null | 'failed'): boolean {
  return editingHood && Boolean(start) && choices === null;
}
