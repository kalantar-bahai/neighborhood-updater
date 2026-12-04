// An estimated age typed instead of a birth year (owner, 2026-12-04: "it is easier to estimate age than to compute a
// birth year"). It is saved as the estimated birth year, this year minus the age, exactly as a typed year is.
// Shared by Create individual and Edit details. today is YYYY-MM-DD.

export const MAX_AGE = 120;
export const AGE_RANGE_ERROR = `Enter an age from 0 to ${MAX_AGE}.`;

/** The estimated birth year for a typed age: null when nothing is typed, 'invalid' when it isn't a whole 0–120. */
export function yearFromAge(text: string, today: string): number | 'invalid' | null {
  const t = text.trim();
  if (!t) return null;
  if (!/^\d{1,3}$/.test(t) || Number(t) > MAX_AGE) return 'invalid';
  return Number(today.slice(0, 4)) - Number(t);
}

export function bornAboutText(year: number): string {
  return `→ born about ${year}`;
}

/** "est. age 30 → born about 1996", so the user sees what will be saved; null for an empty or bad age. */
export function agePreview(text: string, today: string): string | null {
  const year = yearFromAge(text, today);
  return typeof year === 'number' ? `est. age ${text.trim()} ${bornAboutText(year)}` : null;
}
