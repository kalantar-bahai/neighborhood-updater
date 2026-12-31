import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { Household, PermissionSet } from '@/lib/clusterNotebook';
import { PersonEditor, addButtonLabel } from './people/PersonEditor';
import { PersonPanel } from './PersonPanel';
import type { Editing, PendingMove } from './people/shared';

// #664 (owner, Q312 A): on the + Add panel, the choices and one button come first, and the move shows with the ticks.
const perms = { canWrite: true, canAssignRoles: true, assignableRoles: ['promoter'] } as unknown as PermissionSet;
const household = { id: 'h1', size: 3, members: [{ id: 'p1', firstName: 'Nia', familyName: 'Example' }, { id: 'p2', firstName: 'Ravi', familyName: 'Example' }] } as unknown as Household;
const e: Editing = { id: 'p1', name: 'Nia Example', roles: [], isResident: false, isNew: true, placePath: 'Testville > Oak Row', homeNucleus: 'Oak Row', unhideFirst: false, viaAdd: true };
const move: PendingMove = { personId: 'p1', kind: 'in', to: { id: 'n2', name: 'Birchfield', path: 'Testville > Birchfield' }, oldNucleus: 'Oak Row', oldName: 'Oak Row', oldRoles: ['promoter'], keep: true } as PendingMove;
const render = (over: Partial<React.ComponentProps<typeof PersonEditor>> = {}) => renderToStaticMarkup(
  <PersonEditor e={e} isHome permissions={perms} roles={['promoter']} residentEnabled resident ticked={[]} setResident={() => {}} setTicked={() => {}}
    pendingMove={move} setPendingMove={() => {}} srpAt={null} saving={false} saveError="" close={() => {}} save={() => {}} finish={() => {}}
    adding add={() => {}} {...over} />);

describe('+ Add panel (#664)', () => {
  test('the button says what it does', () => {
    expect(addButtonLabel({ move: false, total: null, saving: false })).toBe('Add');
    expect(addButtonLabel({ move: true, total: null, saving: false })).toBe('Move here');
    expect(addButtonLabel({ move: true, total: 3, saving: false })).toBe('Move all 3 people');
    expect(addButtonLabel({ move: true, total: 3, saving: true })).toBe('Moving…');
    expect(addButtonLabel({ move: false, total: null, saving: true })).toBe('Saving…');
  });
  test('Resident ticked: the move, inline with the ticks, and one button; no second step', () => {
    const html = render();
    expect(html).toContain('Lives in: Testville &gt; Oak Row');
    expect(html).toContain('Move here</button>');
    expect(html).not.toContain('Move Nia Example here?');
    expect(html).not.toContain('>Save<');
    // The move lines come after the button: their roles there arrive late and must not push it down.
    expect(html.indexOf('Move here</button>')).toBeLessThan(html.indexOf('Lives in:'));
    expect(html).toContain('>Cancel<');
    // The ticks stay open while the move shows.
    expect(html).not.toMatch(/type="checkbox"[^>]*disabled/);
  });
  test('a household: the note and "Move all N people"', () => {
    const html = render({ e: { ...e, household } });
    expect(html).toContain('Move all 3 people</button>');
    expect(html).toContain('Ravi');
  });
  test('no move: Add, and no move lines', () => {
    const html = render({ pendingMove: null, resident: false });
    expect(html).toContain('>Add</button>');
    expect(html).not.toContain('Lives in:');
  });
  test('a listed person keeps Save and the Move step', () => {
    const html = render({ adding: false, add: undefined, pendingMove: null });
    expect(html).toContain('>Save</button>');
  });
  test('the + Add panel puts its section at the top, and its move is read when picked', () => {
    const card = readFileSync(new URL('./PeopleCard.tsx', import.meta.url), 'utf8');
    const panel = card.slice(card.indexOf('const newPanel = '), card.indexOf('const panel = '));
    // The ticks and button go in PersonView's top, not after Activities and Notes.
    expect(panel).toContain('top={nuc ? (');
    expect(panel).not.toContain('</PersonView>');
    const start = card.slice(card.indexOf('function startEdit('), card.indexOf('async function loadDetails('));
    expect(start).toContain('rolesAt(');
  });
  test('with a top section, the header keeps its summary line while details load (it does not grow)', () => {
    const loading = renderToStaticMarkup(<PersonPanel name="Nia Example" inSrp={null} details={{ status: 'loading' }} top={<div className="pd-section">x</div>} />);
    expect(loading).toContain('<div class="pd-summary">\u00a0</div>');
    expect(loading.indexOf('pd-section')).toBeLessThan(loading.indexOf('Loading…'));
    const plain = renderToStaticMarkup(<PersonPanel name="Nia Example" inSrp={null} details={{ status: 'loading' }} />);
    expect(plain).not.toContain('pd-summary');
  });
});
