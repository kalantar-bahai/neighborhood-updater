import { describe, expect, test, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { PersonDetails } from '@/lib/clusterNotebook';

// Modal portals into document.body, which rendering to HTML doesn't have: draw its panel in place.
vi.mock('@kalantar-bahai/activity-ui', async () => {
  const actual = await vi.importActual<Record<string, unknown>>('@kalantar-bahai/activity-ui');
  return { ...actual, Modal: ({ children }: { children: React.ReactNode }) => <div>{children}</div> };
});
import { PersonDetailsEditor } from './PersonDetailsEditor';

// Inspect (Q191, coordinator 2026-12-12): every value Edit details holds is shown as real text: nothing hidden, no
// inputs, phones and emails as links, entries open; an empty field isn't shown.
const LONG = '1234 Northwest Example Boulevard, Apartment 56B, Building Seven, Rear Entrance by the Garden';
const details = {
  individual: { id: 'p1', firstName: 'Mira', familyName: 'Testwood', middleNames: null, nickname: null, inSrp: true, place: null, placeSync: null, ageCategory: 'ADULT', household: null },
  firstName: 'Mira', familyName: 'Testwood', sex: 'FEMALE', birthdate: '1990-04-02', birthdateIsEstimated: false,
  estimatedAge: 36, isRegistered: true, registrationDate: null, srpComments: null, checks: null,
  address: LONG, phones: ['555-0142', '555-0143'], emails: ['mira@example.org'], devotionalHost: 'CO_HOST',
  canEdit: true, srp: null, fieldSync: [], addressParts: null, location: null, homeNucleus: { id: 'n1', name: 'Birchfield' },
  items: [
    { definitionId: 'i1', name: 'Speaks Spanish', kind: 'MARKER', value: 'true', values: null, options: [], canEdit: true },
    { definitionId: 'i2', name: 'Favourite song', kind: 'VALUE', value: 'A long value that should wrap on a phone screen', values: null, options: [], canEdit: true },
    { definitionId: 'i3', name: 'Programs', kind: 'PROGRAMS', value: null, values: ['cc', 'jy'], options: [{ key: 'cc', label: "Children's class" }, { key: 'jy', label: 'Junior youth' }], canEdit: true, display: 'CHECKBOXES' },
    { definitionId: 'i4', name: 'Camps', kind: 'ENTRIES', value: null, values: null, options: [{ key: 'camp', label: 'Summer camp' }], canEdit: true,
      entries: [{ year: 2024, program: 'camp', name: 'Lakeside', session: 2, ageCategory: null }] },
  ],
  contacts: [{ id: 'c1', relationship: 'MOTHER', name: 'Ana Testwood', phone: '555-0199', email: 'ana@example.org' }], canEditContacts: true,
  caution: { warning: 'Call first', reason: 'Visits only after the CSO has called ahead, please.', setAt: '2026-12-01', canEdit: true }, canEditCaution: true,
  comment: { segments: [{ text: 'Met at the summer picnic.', definitionId: null }] },
  archivedAt: null, canArchive: false,
} as unknown as PersonDetails;
const html = renderToStaticMarkup(
  <PersonDetailsEditor nucleus={null} details={details} inSrp householdSize={2} readOnly onSaved={() => {}} onClose={() => {}} />);

describe('Edit details read-only (Inspect)', () => {
  test('every value is there as text, a long address in full', () => {
    for (const v of ['Mira', 'Testwood', 'Female', '1990-04-02', LONG, 'Birchfield', '555-0142', '555-0143', 'mira@example.org',
      'Co-host', 'Call first', 'Visits only after the CSO has called ahead, please.', 'Speaks Spanish', 'Yes',
      'A long value that should wrap on a phone screen', "Children&#x27;s class, Junior youth", 'Camps', 'Lakeside', '2024',
      'Mother: Ana Testwood', '555-0199', 'ana@example.org', 'Met at the summer picnic.']) {
      expect(html, v).toContain(v);
    }
  });
  test('no inputs, no Save, no add or remove; phones and emails are links', () => {
    expect(html).not.toMatch(/<input|<textarea|<select/);
    expect(html).not.toContain('>Save<');
    expect(html).not.toMatch(/\+ Add|Remove|Add caution|Edit caution/);
    expect(html).toContain('href="tel:5550142"');
    expect(html).toContain('href="mailto:mira@example.org"');
    expect(html).toContain('>Edit</button>');
  });
  test('an empty field is left out', () => {
    const bare = renderToStaticMarkup(<PersonDetailsEditor nucleus={null} readOnly householdSize={0} onSaved={() => {}} onClose={() => {}}
      inSrp details={{ ...details, phones: [], emails: [], contacts: [], devotionalHost: null, items: [], caution: null, comment: null }} />);
    for (const label of ['Phones', 'Emails', 'Contacts', 'Hosts devotionals']) expect(bare, label).not.toContain(`>${label}<`);
  });
});

// Q201: someone who may add people only into the neighborhoods their role is on chooses among those alone, starting on
// this page's, with a place required: no other neighborhoods, no localities (even for a class, group or study circle).
describe('Add person, allowed only by neighborhood (Q201)', () => {
  const template = { ...details, individual: { ...details.individual, id: '', inSrp: false }, homeNucleus: null, canMove: true } as unknown as PersonDetails;
  const render = (require?: 'srp') => renderToStaticMarkup(<PersonDetailsEditor nucleus="Birchfield" details={template} inSrp={false} householdSize={0}
    onSaved={() => {}} onClose={() => {}}
    create={{ cluster: 'Test Cluster', only: ['Birchfield', 'Alder Row'], startNucleus: 'Birchfield', require, onMade: () => {} }} />);
  const select = (html: string) => html.slice(html.indexOf('id="person-neighborhood"'), html.indexOf('</select>', html.indexOf('id="person-neighborhood"')));
  test('only their neighborhoods, this one chosen, required', () => {
    const html = render();
    const options = [...select(html).matchAll(/<option[^>]*value="([^"]*)"/g)].map(m => m[1]);
    // "Choose…" (empty) stays for a required pick; the rest are theirs alone.
    expect(options.sort()).toEqual(['', 'Alder Row', 'Birchfield']);
    expect(select(html)).toMatch(/value="Birchfield" selected/);
    expect(html).toContain('Neighborhood *');
  });
  test('no localities for a class, group or study circle', () => {
    expect(select(render('srp'))).not.toContain('Localities');
  });
});

// Owner 2026-12-14: only a first name, age, sex and a place are required for SRP; never a family name.
describe('PersonDetailsEditor: no family name required', () => {
  test('Family name is never starred for SRP, unless asked for by name', async () => {
    const { readFileSync } = await import('node:fs');
    const src = readFileSync(new URL('./PersonDetailsEditor.tsx', import.meta.url), 'utf8');
    expect(src).toContain("const markOf = (n: SrpNeed) => (needs?.includes(n) || (needSrp && n !== 'familyName') ? ' *' : '');");
    expect(src).not.toContain('found.familyName ??=');
  });
});

// #486: an unchanged birthdate can be sent again, only for someone SRP holds two birthdates for.
describe('send this date again', () => {
  const render = (over: object, props: object = {}) => renderToStaticMarkup(
    <PersonDetailsEditor nucleus={null} details={{ ...details, ...over } as PersonDetails} inSrp householdSize={2} onSaved={() => {}} onClose={() => {}} {...props} />);
  const OFFER = 'This date is right: send it again';
  const refused = { fieldSync: [{ field: 'PHONES', status: 'REFUSED', code: 'BIRTHDATE_MISMATCH', requestedAt: 'x' }] };
  test('offered with the code, or when opened to fix it; not otherwise', () => {
    expect(render(refused)).toContain(OFFER);
    expect(render({}, { fixBirthdate: true })).toContain(OFFER);
    expect(render({})).not.toContain(OFFER);
    expect(render({ ...refused, birthdate: '1990-01-01', birthdateIsEstimated: true })).toContain('This age is right: send it again');
    expect(render({ ...refused, birthdate: null, birthdateIsEstimated: null })).not.toContain('send it again');
    expect(render(refused, { readOnly: true })).not.toContain(OFFER);
  });
});
