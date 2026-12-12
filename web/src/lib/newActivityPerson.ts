// Someone SRP doesn't have yet, added from an activity (#261, cluster-notebook #235). Coordinator 2026-12-03: ask up
// front for what SRP needs, so PERSON_DETAILS_MISSING is a rare fallback. Confirmed with cluster-notebook 2026-12-03:
// first and family name, sex, a birthdate or an estimated birth year (the form asks for an estimated age and sends the
// year it works out to), and a place with a locality.
import type { PlaceSummary } from './clusterNotebook/types';
import type { Sex } from './personEdit';

// Where they are placed: the nucleus's own place when it has a locality (a neighbourhood's setting, or a locality),
// otherwise (an Area, or a nucleus at the cluster) the form asks which locality.
export function placeFor(location: PlaceSummary | null): { kind: 'here'; locationId: string } | { kind: 'ask' } {
  return location && location.locality && (location.type === 'SETTING' || location.type === 'LOCALITY')
    ? { kind: 'here', locationId: location.id }
    : { kind: 'ask' };
}

export type NewPerson = {
  nucleus: string; firstName: string; familyName: string; sex: Sex;
  birth: { birthdate: string } | { estimatedBirthYear: number };
  localityId: string | null;
};

const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

export function parseNewPerson(body: unknown): { ok: true; value: NewPerson } | { ok: false; error: string } {
  const b = (body ?? {}) as Record<string, unknown>;
  const nucleus = text(b.nucleus), firstName = text(b.firstName), familyName = text(b.familyName);
  const fail = (error: string) => ({ ok: false as const, error });
  if (!nucleus) return fail('Missing nucleus');
  if (!firstName) return fail('Enter a first name.');
  if (!familyName) return fail('Enter a family name.');
  if (b.sex !== 'FEMALE' && b.sex !== 'MALE') return fail('Choose female or male.');
  const date = typeof b.birthdate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(b.birthdate) ? b.birthdate : null;
  const year = Number.isInteger(b.estimatedBirthYear) && (b.estimatedBirthYear as number) >= 1900 && (b.estimatedBirthYear as number) <= 2100
    ? (b.estimatedBirthYear as number) : null;
  if (date && b.estimatedBirthYear !== undefined) return fail('Give a birthdate or an estimated age, not both.');
  if (!date && year === null) return fail('Enter a birthdate or an estimated age.');
  const localityId = text(b.localityId) || null;
  return { ok: true, value: { nucleus, firstName, familyName, sex: b.sex, birth: date ? { birthdate: date } : { estimatedBirthYear: year! }, localityId } };
}
