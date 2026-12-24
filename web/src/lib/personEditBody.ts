import type { PersonDetailsPatch } from '@kalantar-bahai/activity-ui';

// Checks the patch the browser sends to PATCH /api/person-details before it goes to cluster-notebook:
// known fields only, right types, and null only where cluster-notebook allows a clear.

const isString = (v: unknown) => typeof v === 'string';
const isList = (v: unknown) => Array.isArray(v) && v.every(isString);
const nullable = (check: (v: unknown) => boolean) => (v: unknown) => v === null || check(v);
const ITEM_KEYS = new Set(['definitionId', 'value', 'values', 'entries', 'newOptions']);
// An entry by year (cluster-notebook #206); ageCategory left out means the person's own.
const ENTRY_KEYS = new Set(['year', 'program', 'name', 'session', 'ageCategory']);
const isEntry = (v: unknown) => {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return false;
  const e = v as Record<string, unknown>;
  return Object.keys(e).every(k => ENTRY_KEYS.has(k)) && Number.isInteger(e.year) && isString(e.program)
    && (e.name === undefined || nullable(isString)(e.name)) && (e.session === undefined || e.session === null || Number.isInteger(e.session))
    && (e.ageCategory === undefined || ['CHILD', 'JUNIOR_YOUTH', 'YOUTH', 'ADULT'].includes(e.ageCategory as string));
};
const isItem = (v: unknown) => {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return false;
  const o = v as Record<string, unknown>;
  return Object.keys(o).every(k => ITEM_KEYS.has(k)) && typeof o.definitionId === 'string' && o.definitionId !== ''
    && (!('value' in o) || nullable(isString)(o.value)) && (!('values' in o) || nullable(isList)(o.values))
    && (!('entries' in o) || (Array.isArray(o.entries) && o.entries.every(isEntry)))
    && (!('newOptions' in o) || isList(o.newOptions));
};
const CONTACT_KEYS = ['id', 'relationship', 'name', 'phone', 'email'];
const isContact = (v: unknown) => {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return false;
  const c = v as Record<string, unknown>;
  return Object.keys(c).every(k => CONTACT_KEYS.includes(k))
    && ['MOTHER', 'FATHER', 'GUARDIAN', 'OTHER'].includes(c.relationship as string)
    && ['id', 'name', 'phone', 'email'].every(k => c[k] === undefined || nullable(isString)(c[k]));
};

const FIELDS: Record<keyof PersonDetailsPatch, (v: unknown) => boolean> = {
  firstName: isString,
  familyName: nullable(isString),
  sex: v => v === 'FEMALE' || v === 'MALE',
  birthdate: v => isString(v) && /^\d{4}-\d{2}-\d{2}$/.test(v as string),
  estimatedBirthYear: v => Number.isInteger(v),
  address: nullable(isString),
  phones: isList,
  emails: isList,
  devotionalHost: v => v === null || v === 'HOST' || v === 'CO_HOST',
  items: v => Array.isArray(v) && v.length > 0 && v.every(isItem),
  contacts: v => Array.isArray(v) && v.every(isContact),
};

export function parsePatch(body: unknown): PersonDetailsPatch | { error: string } {
  if (typeof body !== 'object' || body === null || Array.isArray(body) || Object.keys(body).length === 0) {
    return { error: 'Nothing to save' };
  }
  for (const [key, value] of Object.entries(body)) {
    if (!Object.hasOwn(FIELDS, key)) return { error: `Unknown field: ${key}` };
    if (!FIELDS[key as keyof PersonDetailsPatch](value)) return { error: `Wrong value for ${key}` };
  }
  if ('birthdate' in body && 'estimatedBirthYear' in body) {
    return { error: 'Give a birthdate or an estimated age, not both' };
  }
  return body as PersonDetailsPatch;
}
