// The tag picker for multi-choice items shown as TAGS (#234, cluster-notebook #211): type, pick a suggestion, or add the
// text as a new option. Browser-safe. cluster-notebook decides in the end (ITEM_BAD_NEW_OPTION, ITEM_TAG_IN_USE).

type Option = { key: string; label: string };

// Confirmed with cluster-notebook 2026-12-02 (their #211): a new label is matched to an option ignoring case, spacing and
// accents ("Espanol" selects "Español"); its tag is the label with accents folded, which must be letters, digits, spaces
// and _ . / -, start and end with a letter or digit, 40 at most.
export const NEW_OPTION_MESSAGE = 'An option can use letters, digits, spaces and . / - _ (at most 40 characters), starting and ending with a letter or digit.';
const TAG = /^[A-Za-z0-9](?:[A-Za-z0-9 _./-]*[A-Za-z0-9])?$/;
const TAG_MAX = 40;

const stripAccents = (s: string) => s.normalize('NFD').replace(/\p{Mn}/gu, '');

export function foldText(s: string): string {
  return stripAccents(s).toLowerCase().trim().replace(/\s+/g, ' ');
}

// Options not yet chosen whose label contains the text; those starting with it first, then in option order.
export function suggestOptions<O extends Option>(options: O[], chosen: string[], text: string, max = 8): O[] {
  const want = foldText(text);
  if (!want) return [];
  const open = options.filter(o => !chosen.includes(o.key));
  const starts = open.filter(o => foldText(o.label).startsWith(want));
  const contains = open.filter(o => !foldText(o.label).startsWith(want) && foldText(o.label).includes(want));
  return [...starts, ...contains].slice(0, max);
}

export function matchingOption<O extends Option>(options: O[], text: string): O | undefined {
  const want = foldText(text);
  return options.find(o => foldText(o.label) === want);
}

export function newOptionProblem(label: string): string | null {
  const tag = stripAccents(label.trim().replace(/\s+/g, ' '));
  return TAG.test(tag) && tag.length <= TAG_MAX ? null : NEW_OPTION_MESSAGE;
}
