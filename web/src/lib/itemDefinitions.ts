import type { AgeCategory, ItemDefinition, ItemDefinitionInput } from './clusterNotebook';
import type { ItemDisplay, ItemKind } from './personEdit';
import { validateDraft, type YearEntry } from './itemEntries';

// The admin page's form for one comment item definition (stage 2a): its values as typed, what is sent, and the checks
// before sending. Browser-safe. cluster-notebook checks the same again (ITEM_NAME_REQUIRED, ITEM_BAD_OPTIONS, ...).

export const KIND_LABELS: Record<ItemKind, string> = {
  MARKER: 'Yes/no', VALUE: 'Text', CHOICE: 'One of a list', PROGRAMS: 'Programs taken part in', ENTRIES: 'Entries by year',
};
// ENTRIES: its options are the programs.
export const hasOptions = (kind: ItemKind) => kind === 'CHOICE' || kind === 'PROGRAMS' || kind === 'ENTRIES';
// cluster-notebook's caps (2026-12-02).
const NAME_MAX = 80;
// cluster-notebook's rule for an SRP tag, a variant or an option's tag (2026-12-02): stored without the '#' or '=', which
// it writes itself (#hispanic, #SCH=Elm School).
// Confirmed with cluster-notebook 2026-12-02 (their #188): a tag starts and ends with a letter or digit.
const TAG = /^[A-Za-z0-9](?:[A-Za-z0-9._-]{0,38}[A-Za-z0-9])?$/;
const badTag = (t: string) => t.trim() !== '' && !TAG.test(t.trim());

export interface DefinitionForm {
  name: string; kind: ItemKind;
  options: { key?: string; label: string; srpTag: string }[];
  places: string[]; ages: AgeCategory[];
  // true: whoever may edit the person (sent as null).
  seeAll: boolean; seeRoles: string[]; editAll: boolean; editRoles: string[];
  srpTag: string;
  // One per line.
  srpVariants: string;
  position: number;
  // ENTRIES: the combinations offered when adding, as typed. program: programRef of an option.
  known: KnownRow[];
  // PROGRAMS: checkboxes, or a tag picker where people add options (cluster-notebook #211).
  display: ItemDisplay;
}
export interface KnownRow { year: string; program: string; name: string; session: string }
export type DefinitionErrors = Partial<Record<'name' | 'options' | 'srpTag' | 'srpVariants' | 'seeRoles' | 'editRoles' | 'known', string>>;

// How a known entry names its program. Confirmed with cluster-notebook 2026-12-02 (their #206): by the option's key, or
// by its tag, so a program added in the same save can be used. Null for a new option with no tag yet.
export const programRef = (o: { key?: string; srpTag: string }): string | null => o.key ?? (o.srpTag.trim() || null);

export function emptyDefinitionForm(position: number): DefinitionForm {
  return {
    name: '', kind: 'MARKER', options: [], places: [], ages: [],
    seeAll: true, seeRoles: [], editAll: true, editRoles: [], srpTag: '', srpVariants: '', position, known: [], display: 'CHECKBOXES',
  };
}

export function toDefinitionForm(d: ItemDefinition): DefinitionForm {
  return {
    name: d.name, kind: d.kind,
    options: d.options.map(o => ({ key: o.key, label: o.label, srpTag: o.srpTag ?? '' })),
    places: [...d.appliesToPlaces], ages: [...d.appliesToAges],
    seeAll: d.seeRoles === null, seeRoles: [...(d.seeRoles ?? [])],
    editAll: d.editRoles === null, editRoles: [...(d.editRoles ?? [])],
    srpTag: d.srpTag ?? '', srpVariants: d.srpVariants.join('\n'), position: d.position,
    known: (d.known ?? []).map(k => ({ year: String(k.year), program: k.program, name: k.name ?? '', session: k.session === null ? '' : String(k.session) })),
    display: d.display ?? 'CHECKBOXES',
  };
}

const blankToNull = (s: string) => s.trim() || null;
const liveOptions = (f: DefinitionForm) => (hasOptions(f.kind) ? f.options.filter(o => o.key || o.label.trim()) : []);

export function toDefinitionInput(f: DefinitionForm): ItemDefinitionInput {
  return {
    name: f.name.trim(), kind: f.kind,
    options: liveOptions(f).map(o => ({ ...(o.key ? { key: o.key } : {}), label: o.label.trim(), srpTag: blankToNull(o.srpTag) })),
    appliesToPlaces: [...f.places], appliesToAges: [...f.ages],
    seeRoles: f.seeAll ? null : [...f.seeRoles], editRoles: f.editAll ? null : [...f.editRoles],
    srpTag: blankToNull(f.srpTag),
    srpVariants: [...new Set(f.srpVariants.split('\n').map(v => v.trim()).filter(Boolean))],
    position: f.position,
    // Left out for other kinds (a list there is refused).
    ...(f.kind === 'ENTRIES' ? { known: f.known.map(knownEntry) } : {}),
    // Left out for other kinds too (refused there).
    ...(f.kind === 'PROGRAMS' ? { display: f.display } : {}),
  };
}

function knownEntry(k: KnownRow): Omit<YearEntry, 'ageCategory'> {
  return { year: Number(k.year.trim()), program: k.program, name: k.name.trim() || null, session: k.session.trim() ? Number(k.session.trim()) : null };
}

export function validateDefinition(f: DefinitionForm): DefinitionErrors {
  const errors: DefinitionErrors = {};
  const name = f.name.trim();
  if (!name) errors.name = 'Enter a name';
  else if (name.length > NAME_MAX) errors.name = `${NAME_MAX} characters at most`;

  if (hasOptions(f.kind)) {
    const options = liveOptions(f);
    const labels = options.map(o => o.label.trim().toLowerCase());
    if (options.length === 0) errors.options = 'Add an option';
    else if (labels.some(l => !l)) errors.options = 'Name every option';
    else if (labels.some(l => l.length > NAME_MAX)) errors.options = `Option names: ${NAME_MAX} characters at most`;
    else if (new Set(labels).size < labels.length) errors.options = 'Two options have the same name';
    else if (options.some(o => badTag(o.srpTag))) errors.options = 'Tags: letters and digits, with - _ . only between them';
    else if (f.kind === 'CHOICE' && f.srpTag.trim()) {
      // Confirmed with cluster-notebook 2026-12-02 (their #188): a tagged CHOICE is written #TAG=<option tag>, so every
      // option needs its own tag, and none may read as another option's name.
      const tags = options.map(o => o.srpTag.trim().toLowerCase());
      if (tags.some(t => !t)) errors.options = 'Give every option a tag';
      else if (new Set(tags).size < tags.length) errors.options = 'Two options have the same tag';
      else if (tags.some((t, i) => labels.some((l, j) => j !== i && l === t))) errors.options = "A tag is another option's name";
    }
  }
  if (f.kind === 'ENTRIES' && !errors.options) {
    // Confirmed with cluster-notebook 2026-12-02 (their #206): written to SRP as tags, so the item and every program need one.
    const options = liveOptions(f);
    if (options.some(o => !o.srpTag.trim())) errors.options = 'Give every program a tag';
    else {
      const programs = options.flatMap(o => [o.key, o.srpTag.trim()].filter((r): r is string => Boolean(r)).map(key => ({ key, label: o.label })));
      const earlier: YearEntry[] = [];
      for (const [i, k] of f.known.entries()) {
        const problem = validateDraft({ ...k, ageCategory: '' }, programs, earlier);
        if (problem) { errors.known = `Row ${i + 1}: ${problem}`; break; }
        earlier.push({ ...knownEntry(k), ageCategory: null });
      }
    }
  }
  if (f.kind === 'ENTRIES' && !f.srpTag.trim()) errors.srpTag = 'Entries by year need an SRP tag';
  else if (badTag(f.srpTag)) errors.srpTag = 'Letters and digits, with - _ . only between them';
  if (f.srpVariants.split('\n').some(badTag)) errors.srpVariants = 'Letters and digits, with - _ . only between them';
  if (!f.seeAll && f.seeRoles.length === 0) errors.seeRoles = 'Choose a role';
  if (!f.editAll && f.editRoles.length === 0) errors.editRoles = 'Choose a role';
  return errors;
}

// Moving a definition up (-1) or down (+1) in a list sorted by position: it swaps positions with its neighbour, so two
// updates, each the whole definition. Nothing at either end.
export function moveDefinition(list: ItemDefinition[], id: string, dir: -1 | 1): { id: string; input: ItemDefinitionInput }[] {
  const i = list.findIndex(d => d.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= list.length) return [];
  const a = list[i], b = list[j];
  return [
    { id: a.id, input: { ...toDefinitionInput(toDefinitionForm(a)), position: b.position } },
    { id: b.id, input: { ...toDefinitionInput(toDefinitionForm(b)), position: a.position } },
  ];
}

// Roles an item's "who can see / edit" may name (confirmed with cluster-notebook 2026-12-02: the exact strings the
// permission rules accept; Administrator and CSO of the cluster always may, so they aren't offered). A role already on
// a definition but not listed here (e.g. the other spelling ABM-Assistant) is offered after them, so it isn't lost.
export const ITEM_ROLES: { role: string; label: string }[] = [
  { role: 'accompanier', label: 'Accompanying' },
  { role: 'contact', label: 'Contact' },
  { role: 'ATC', label: 'ATC' },
  { role: 'ATC-Collaborator', label: 'ATC collaborator' },
  { role: 'CIC', label: 'CIC' },
  { role: 'CIC-Collaborator', label: 'CIC collaborator' },
  { role: 'LSA', label: 'LSA' },
  { role: 'abm-assistant', label: 'ABM assistant' },
];

export function roleChoices(held: string[]): { role: string; label: string }[] {
  const extra = [...new Set(held)].filter(r => !ITEM_ROLES.some(x => x.role === r)).map(role => ({ role, label: role }));
  return [...ITEM_ROLES, ...extra];
}
