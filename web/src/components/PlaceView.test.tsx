import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { PlaceData } from '@/lib/place';
import type { PlaceShow } from '@/lib/nucleusUrl';
import { ESTIMATE_LABELS } from '@/lib/ringFigures';
import PlaceView from './PlaceView';

// A place's page as first seen, or with the cards in `open` opened or closed (#518).
const place: PlaceData = {
  id: 'l1', type: 'LOCALITY', name: 'Sampleton', cluster: { id: 'c1', name: 'NC-1 Example' }, grouping: null,
  population: 61960, populationNote: null, households: 25123, householdsNote: null, roles: {}, nucleusIds: [], localities: [], srp: null,
  organization: 'ASSEMBLY', assembly: { members: [], canEdit: false }, canEditFields: true, narrative: null,
};
const ALL: PlaceShow = { side: 'EVERYONE', registered: 'ALL' };
const html = (show: PlaceShow = ALL, open: Record<string, boolean> = {}, p: Partial<PlaceData> = {}) => renderToStaticMarkup(
  <PlaceView place={{ ...place, ...p }} show={show} onShow={() => {}} rows={[]} openState={{ open, onOpenChange: () => {} }} addChild={{ can: () => false, open: () => {} }}
    onBack={() => {}} onOpenNucleus={() => {}} onOpenPlace={() => {}} onOpenSpace={() => {}} onOpenActivities={() => {}} refreshKey={0} onSaved={() => {}} />);
// Each card: its title and what is under it.
const cards = (h: string) => h.split('<div class="card"').slice(1).map(c => ({ title: /[▼▶]<\/span>([^<]*)/.exec(c)![1], open: c.includes('card-body'), body: c }));
const body = (h: string, title: string) => cards(h).find(c => c.title.startsWith(title))!.body;

describe('a place’s page, as a nucleus’s', () => {
  it('has its cards in the nucleus page’s order, open and closed as there', () => {
    expect(cards(html()).map(c => `${c.open ? 'v' : '>'} ${c.title}`)).toEqual([
      '> Identity', '> Assembly', '> Feast, Fund and Holy Days', '> Map', '> Included nuclei · 0', 'v Concentric Circles', 'v People', 'v Families', 'v Activities', '> Gatherings', 'v Narrative', '> Overview',
    ]);
    expect(cards(html(ALL, {}, { type: 'CLUSTER', assembly: null })).map(c => c.title)).toContain('Localities · 0');
  });
  it('keeps a card as the user left it', () => {
    const h = html(ALL, { identity: true, people: false });
    expect(cards(h).filter(c => ['Identity', 'People'].includes(c.title)).map(c => c.open)).toEqual([true, false]);
  });
  it('shows the population first in the Overview and as the outer ring, the households first in Families, neither in Identity', () => {
    const h = html(ALL, { overview: true, identity: true });
    const labels = [...body(h, 'Overview').matchAll(/<label[^>]*>([^<]+)/g)].map(m => m[1]);
    expect(labels).toEqual(Object.values(ESTIMATE_LABELS));
    expect(body(h, 'Overview')).toContain('value="61,960"');
    expect(body(h, 'Concentric')).toMatch(/61,960/);
    expect(body(h, 'Families')).toContain('value="25,123"');
    expect(body(h, 'Families').indexOf('Total Households')).toBeLessThan(body(h, 'Families').indexOf('type="search"'));
    expect(body(h, 'Identity')).not.toMatch(/Total (Population|Households)/);
  });
  it.each<PlaceShow>([{ side: 'EVERYONE', registered: 'REGISTERED' }, { side: 'NOT_IN_NUCLEUS', registered: 'ALL' }])('shows neither beside part of the people: %o', show => {
    expect(html(show, { overview: true, identity: true })).not.toMatch(/Total (Population|Households)|Residing|61,960|25,123/);
  });
  it('shows the Assembly card only for an Assembly', () => {
    for (const organization of ['REGISTERED_GROUP', 'NONE', null] as const) expect(cards(html(ALL, {}, { organization })).map(c => c.title)).not.toContain('Assembly');
  });
  it('has the organization and contact in Identity: each changed by those who may, shown to others', () => {
    const identity = (p: Partial<PlaceData>) => body(html(ALL, { identity: true, assembly: true }, { contactEmail: 'lsa@example.org', contactEmailNote: { text: 'From SRP', title: 'From SRP' }, ...p }), 'Identity');
    expect(identity({})).toContain('<a href="mailto:lsa@example.org"');
    // SRP's value: a green dot with the words behind it, not a line of text (#532).
    expect(identity({})).toMatch(/Contact Email<span role="img" aria-label="From SRP" title="From SRP"[^>]*background:#38a169/);
    expect(identity({})).not.toContain('>From SRP<');
    expect(identity({})).toContain('Not recorded');
    expect(identity({})).not.toMatch(/<select|type="email"/);
    // An Assembly's member: the contact, not the organization.
    expect(identity({ canEditContact: true })).toMatch(/<input type="email"[^>]*value="lsa@example.org"/);
    expect(identity({ canEditContact: true })).not.toContain('<select');
    expect(identity({ canEditOrganization: true })).toMatch(/<option value="">—<\/option><option value="ASSEMBLY" selected="">Assembly<\/option><option value="REGISTERED_GROUP">Registered group<\/option><option value="NONE">None<\/option>/);
  });
  it('shows beside each contact how it stands with SRP as a dot, spells out only what someone must act on, and nothing when there is nothing to report (#524, #532)', () => {
    const identity = (p: Partial<PlaceData>) => body(html(ALL, { identity: true }, { contactEmail: 'lsa@example.org', contactPhone: '919-555-0100', ...p }), 'Identity');
    const at = (status: 'ON_ITS_WAY' | 'NOT_SENT' | 'REFUSED') => ({ status, code: null, requestedAt: 'x' });
    for (const canEditContact of [true, false]) {
      const h = identity({ canEditContact, contactEmailSync: at('ON_ITS_WAY'), contactPhoneSync: at('NOT_SENT') });
      expect(h).toMatch(/Contact Email<span role="img" aria-label="On its way to SRP"[^>]*background:#d69e2e.*Contact Phone<span role="img" aria-label="Here only, not sent to SRP"[^>]*background:#e53e3e/);
      expect(h).not.toMatch(/>(On its way to SRP|Here only, not sent to SRP)</);
      const refused = identity({ canEditContact, contactEmailSync: at('REFUSED') });
      expect(refused).toMatch(/aria-label="SRP refused this change. It stays here only."[^>]*background:#e53e3e/);
      expect(refused).toContain('>SRP refused this change. It stays here only.<');
      expect(identity({ canEditContact })).not.toMatch(/SRP/);
    }
  });
  it('shows each Assembly member’s dot for their tag in SRP, not the person’s own (#535)', () => {
    const m = (id: string, name: string, sync: unknown) => ({ id, name, inSrp: true, canOpen: false, offices: [], sync });
    const h = body(html(ALL, { assembly: true }, { assembly: { canEdit: false, members: [
      m('1', 'Ana Example', null), m('2', 'Bo Example', { status: 'ON_ITS_WAY', code: null, requestedAt: 'x' }), m('3', 'Cy Example', { status: 'NOT_SENT', code: 'NOT_IN_SRP', requestedAt: null }),
    ] } } as never), 'Assembly');
    expect(h).toMatch(/Ana Example<span role="img" aria-label="In SRP".*Bo Example<span role="img" aria-label="On its way to SRP".*Cy Example<span role="img" aria-label="Here only: not in SRP"/);
    expect(h.match(/role="img"/g)).toHaveLength(3);
  });
  it('lets only those who may edit the two', () => {
    const total = (h: string) => /Total Households<\/label>.*?<input[^>]*>/.exec(h)![0];
    expect(total(html())).not.toContain('readOnly');
    expect(total(html(ALL, {}, { canEditFields: false }))).toContain('readOnly');
  });
});

describe('a place’s People card, as a nucleus’s (#538)', () => {
  it('has the nucleus bar: who, age, sort and the search', () => {
    const h = body(html(), 'People');
    for (const label of ['Filter people', 'Filter by age', 'Sort people', 'Search names']) expect(h).toContain(`aria-label="${label}"`);
    expect(h).toContain('<option value="resident">Resident</option>');
    expect(h).not.toMatch(/value="(member|hidden)"/);
  });
  it('Families has the same bar, and Start a family only for whoever may (#538)', () => {
    const h = body(html(ALL, {}, { canStartFamily: true }), 'Families');
    for (const label of ['Filter families', 'Filter by age', 'Sort families', 'Search names']) expect(h).toContain(`aria-label="${label}"`);
    expect(h).toContain('>Start a family</button>');
    expect(body(html(ALL, {}, { canStartFamily: false }), 'Families')).not.toContain('Start a family');
  });
  it('offers + Add only to whoever may add a person here', () => {
    expect(body(html(ALL, {}, { canAddPerson: true }), 'People')).toContain('>+ Add</button>');
    expect(body(html(ALL, {}, { canAddPerson: false }), 'People')).not.toContain('+ Add');
  });
});
