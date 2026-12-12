import { describe, expect, test } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { NeighborhoodField } from './NeighborhoodField';

// Q191 part C (owner on the mocks): under Address, "Use <nucleus>" (no sentence), the drop-down, and "Also moves: …"
// only once a different neighborhood is chosen; the keep-roles tick under it (coordinator, #394).
const base = {
  name: 'Ana Example', current: 'Maple Court', choices: ['Birch Row', 'Cedar Walk', 'Maple Court'], suggestion: null as string | null,
  alsoMoves: ['Ravi', 'Lena'], oldRoles: ['accompanier'], keep: true, disabled: false,
  onChoose: () => {}, onKeep: () => {},
};
const html = (over: Partial<typeof base> & { value?: string }) => renderToStaticMarkup(<NeighborhoodField value="Maple Court" {...base} {...over} />);

describe('NeighborhoodField', () => {
  test('unchanged: the drop-down on the current one, nothing else', () => {
    const h = html({});
    expect(h).toContain('>Neighborhood</label>');
    expect(h).toMatch(/<option value="Maple Court" selected="">/);
    expect(h).not.toContain('Also moves');
    expect(h).not.toContain('Keep roles');
    expect(h).not.toContain('Use ');
  });
  test('a different one chosen: Also moves, then the keep-roles tick', () => {
    const h = html({ value: 'Cedar Walk' });
    expect(h).toContain('Also moves: Ravi, Lena');
    expect(h).toContain('Ana Example is Accompanying 🤝 at Maple Court.');
    expect(h).toContain('Keep roles at Maple Court (still working there)');
    const onItsPage = renderToStaticMarkup(<NeighborhoodField {...base} value="Cedar Walk" here="Maple Court" />);
    expect(onItsPage).toContain('Keep roles here (still working in this nucleus)');
  });
  test('a suggestion other than the chosen one: a Use button, and only then', () => {
    expect(html({ suggestion: 'Cedar Walk' })).toContain('>Use Cedar Walk</button>');
    expect(html({ suggestion: 'Maple Court' })).not.toContain('Use Maple Court');
    expect(html({ suggestion: 'Elsewhere' })).not.toContain('Use Elsewhere');
  });
  test('no nucleus yet: Choose…, no roles question', () => {
    const h = html({ current: null as unknown as string, value: '' });
    expect(h).toContain('Choose…');
    expect(html({ current: null as unknown as string, value: 'Birch Row' })).not.toContain('Keep roles');
  });
});

// Q195: for a class, group or study circle, the cluster's localities too, grouped under the neighborhoods.
describe('NeighborhoodField with localities', () => {
  test('two groups; a locality by its id', () => {
    const h = renderToStaticMarkup(<NeighborhoodField value="" current={null} name="Ana" choices={['Cedar Walk']} suggestion={null} alsoMoves={[]} oldRoles={[]}
      keep disabled={false} onChoose={() => {}} onKeep={() => {}} localities={[{ id: 'l1', name: 'Chapel Hill' }]} />);
    expect(h).toContain('<optgroup label="Neighborhoods"><option value="Cedar Walk">Cedar Walk</option></optgroup>');
    expect(h).toContain('<optgroup label="Localities"><option value="locality:l1">Chapel Hill</option></optgroup>');
  });
});

// Review of #412: the starting neighborhood shows as chosen even before the choices arrive.
describe('NeighborhoodField, a choice not yet listed', () => {
  test('shown and selected', () => {
    const h = renderToStaticMarkup(<NeighborhoodField value="Cedar Walk" current={null} name="Ana" choices={[]} suggestion={null} alsoMoves={[]} oldRoles={[]}
      keep disabled={false} onChoose={() => {}} onKeep={() => {}} />);
    expect(h).toMatch(/<option value="Cedar Walk" selected="">Cedar Walk<\/option>/);
  });
});
