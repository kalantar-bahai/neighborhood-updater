import { readFileSync } from 'node:fs';
import { describe, expect, test, vi } from 'vitest';
// Merge with… navigates; rendering to HTML has no app router.
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
import { renderToStaticMarkup } from 'react-dom/server';
import type { Participation, PersonDetails } from '@/lib/clusterNotebook';
import { PersonView, personFromDetails, type PersonBasics } from './PersonView';

// The owner (#373): one person view on the People card, in the person popup (Home search, Tags to fix) and on the admin
// Roles card. Everything common is drawn from the person's own data; a screen passes only what is its own.
const entry: Participation = {
  activityId: 'a1', activityType: 'cc', heldAt: 'Maple Court', role: 'PARTICIPANT', studyItem: 'Grade 1', studyItemTitle: 'Grade 1',
  startDate: '2026-01-10', endDate: null, completed: false, current: true, studyItemShortName: 'G1', personCompleted: null,
  localityName: 'Testville', rostersReadAt: '2026-12-01T10:00:00Z',
};
const details = {
  individual: { id: 'p1', firstName: 'Ada', familyName: 'Example', middleNames: null, nickname: null, inSrp: true, place: null,
    placeSync: { status: 'pending', code: 'HOUSEHOLD_DIFFERS_IN_SRP' } },
  estimatedAge: 34, isRegistered: true, checks: null, phones: ['555-0100'], emails: [], address: '10 Example Lane',
  canEdit: true, archivedAt: null, participation: [entry], homeNucleus: { id: 'n1', name: 'Birchfield' },
} as unknown as PersonDetails;
// The People card has the person from its list row; the popup and Roles from their details. Same person, same data.
const fromRow: PersonBasics = { id: 'p1', name: 'Ada Example', inSrp: true, archived: false, placeSync: details.individual.placeSync, participation: [entry], nucleus: 'Birchfield' };
const ready = { status: 'ready' as const, details };
const render = (person: PersonBasics, slots: Partial<React.ComponentProps<typeof PersonView>> = {}) =>
  renderToStaticMarkup(<PersonView person={person} details={ready} onOpenDetails={() => {}} onChanged={() => {}} {...slots} />);

describe('PersonView (#373)', () => {
  test('the same person gives the same view, whether the screen had a list row or only their details', () => {
    expect(render(personFromDetails(details))).toBe(render(fromRow));
  });
  test('the common part: name with SRP dot, age and Registered, contact, Neighborhood, held-move note, the action row, ACTIVITIES', () => {
    const html = render(fromRow);
    expect(html).toContain('aria-label="In SRP"');
    expect(html).toContain('Age 34 · Registered');
    expect(html).toContain('555-0100');
    expect(html).toContain('SRP has a different household for them');
    expect(html).toContain('<dt>Neighborhood</dt><dd>Birchfield</dd>');
    expect(html).toContain('aria-label="Inspect" title="Inspect"');
    expect(html).toContain('aria-label="Edit" title="Edit"');
    expect(html).toContain('(1 current)</span>');
  });
  test("a screen's own parts are added, never in place of the common ones", () => {
    const html = render(fromRow, { action: <button>Close</button>, children: <div>Roles here</div> });
    for (const own of ['>Close<', 'Roles here']) expect(html).toContain(own);
    expect(html).toContain('aria-label="Edit"');
    expect(html).toContain('(1 current)</span>');
  });
  test('Inspect whenever their details can be read; Edit only when the server says canEdit', () => {
    const html = render(fromRow, { details: { status: 'ready', details: { ...details, canEdit: false } } });
    expect(html).toContain('aria-label="Inspect"');
    expect(html).not.toContain('aria-label="Edit"');
  });
  test('no Neighborhood row for someone with no nucleus', () => {
    expect(render({ ...fromRow, nucleus: null }, { details: { status: 'ready', details: { ...details, homeNucleus: null } } })).not.toContain('Neighborhood');
  });
  test('the People card, the popup and the Admin person panel (Roles) all use it, and none draws a person panel of its own', () => {
    for (const file of ['./PeopleCard.tsx', './PersonPopup.tsx', './admin/AdminPersonPanel.tsx']) {
      const src = readFileSync(new URL(file, import.meta.url), 'utf8');
      expect(src, file).toContain('<PersonView');
      expect(src, file).not.toMatch(/<PersonPanel|<ActivitiesSection|PersonSrpDot|>Edit details</);
    }
  });
});

// Coordinator 2026-12-12 (#392): a hidden person's who/when/why shows on the person; from PersonDetails.hides
// (cluster-notebook #435), so on every screen.
describe('PersonView, hidden', () => {
  test('one small line with who hid them, when and why, naming the nucleus', () => {
    const hides = [{ nucleus: { id: 'n1', name: 'Maple Court' }, hiddenAt: '2026-11-23T10:00:00Z', hiddenBy: null, reason: 'moved away' }];
    const html = render(fromRow, { details: { status: 'ready', details: { ...details, hides } } });
    expect(html).toContain('Hidden from Maple Court on 2026-11-23: moved away');
  });
  test('nothing when not hidden', () => {
    expect(render(fromRow)).not.toContain('Hidden on');
  });
});

// Live bug from #408 (owner): ACTIVITIES repeated above NOTES while typing a note. ActivitiesSection and NotesSection
// were siblings with the same key (the person's id); React leaves extra copies behind on each re-render.
describe('PersonView, sections', () => {
  test('one ACTIVITIES and one NOTES, and no two siblings share a key', () => {
    const errors: string[] = [];
    const spy = vi.spyOn(console, 'error').mockImplementation((...a: unknown[]) => { errors.push(a.map(String).join(' ')); });
    const withNotes = { ...details, noteCount: 3, canAddNote: true } as PersonDetails;
    let html = '';
    for (let i = 0; i < 3; i++) html = render(fromRow, { details: { status: 'ready', details: withNotes } });
    spy.mockRestore();
    expect(html.match(/>Activities</g)?.length).toBe(1);
    expect(html.match(/>Notes</g)?.length).toBe(1);
    expect(errors.filter(e => /same key/i.test(e))).toEqual([]);
  });
  // An LSA never gets notes (cluster-notebook #534): "Notes (0)" would read as there being none (#502).
  test('no NOTES for someone who sees none and may not add one; NOTES (0) for someone who may', () => {
    const html = (noteCount: number, canAddNote: boolean) => render(fromRow, { details: { status: 'ready', details: { ...details, noteCount, canAddNote } as PersonDetails } });
    expect(html(0, false)).not.toContain('>Notes<');
    expect(html(0, true)).toContain('>Notes<');
    expect(html(2, false)).toContain('>Notes<');
  });
  // Server rendering doesn't warn about duplicate keys (only a client re-render shows the bug), so check the keys:
  // the sections PersonView draws side by side never share one.
  test("the sections' keys differ", () => {
    const src = readFileSync(new URL('./PersonView.tsx', import.meta.url), 'utf8');
    const keys = [...src.matchAll(/<(ActivitiesSection|NotesSection)\s+key=\{([^}]+)\}/g)].map(m => m[2]);
    expect(keys.length).toBe(2);
    expect(new Set(keys).size).toBe(keys.length);
  });
});

// Admin → People not in SRP (owner 2026-12-14): the header can show the list's own status dot (yellow included).
describe('PersonPanel: a dot of the screen\'s own', () => {
  test('in place of the green or red one', async () => {
    const { renderToStaticMarkup } = await import('react-dom/server');
    const { PersonPanel } = await import('./PersonPanel');
    const h = renderToStaticMarkup(<PersonPanel name="Ana Example" inSrp={false} details={null} dot={<span aria-label="Scheduled for SRP: on its way" />} />);
    expect(h).toContain('aria-label="Scheduled for SRP: on its way"');
    expect(h).not.toContain('Not linked to SRP');
  });
});
