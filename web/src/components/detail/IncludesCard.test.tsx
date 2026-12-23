import { describe, expect, test, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { NucleusSummary } from '@/types';

const answer = { includes: { nuclei: [
  { id: 'n1', name: 'Alder - N', parentName: 'Alder', locality: 'Elmtown' },
  { id: 'n2', name: 'Birch - N', parentName: null, locality: 'Elmtown' },
], others: 2 }, candidates: [{ id: 'n3', name: 'Cedar - N', parentName: 'Cedar', locality: 'Elmtown' }] };
// The first render has no answer yet: hand it one, as the read would.
vi.mock('react', async () => {
  const actual = await vi.importActual<typeof import('react')>('react');
  return { ...actual, useState: (v: unknown) => actual.useState(v === null ? answer : v) };
});
import IncludesCard from './IncludesCard';

const row = (nucleus: string) => ({ nucleus, cluster: 'C', locality: 'Elmtown', nucleusType: 'Neighborhood' } as NucleusSummary);
const render = (canEdit: boolean) => renderToStaticMarkup(
  <IncludesCard area="North Side" canEdit={canEdit} rows={[row('Alder - N')]} open setOpen={() => {}} onOpenNucleus={() => {}} onChanged={() => {}} />);

describe('IncludesCard (#550)', () => {
  test('each included nucleus with where it really sits, and those not seen as a count', () => {
    const html = render(true);
    expect(html).toContain('Included nuclei · 4');
    expect(html).toMatch(/Alder - N<\/span><span[^>]*>\(in Alder\)/);
    expect(html).toContain('Birch - N');
    expect(html).toMatch(/\(in Elmtown\)/);
    expect(html).toContain('+ 2 you can&#x27;t see');
  });
  test('Change only for someone who may edit the Area', () => {
    expect(render(true)).toContain('>Change</button>');
    expect(render(false)).not.toContain('Change');
  });
});
