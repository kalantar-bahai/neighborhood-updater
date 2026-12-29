import { describe, expect, test } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { NucleusSummary } from '@/types';

const answer = { includes: { nuclei: [
  { id: 'n1', name: 'Alder - N', parentName: 'Alder', locality: 'Elmtown' },
  { id: 'n2', name: 'Birch - N', parentName: null, locality: 'Elmtown' },
], others: 2, localities: [], counties: [] } };
import IncludesCard from './IncludesCard';

const row = (nucleus: string) => ({ nucleus, cluster: 'C', locality: 'Elmtown', nucleusType: 'Neighborhood' } as NucleusSummary);
const render = (canEdit: boolean) => renderToStaticMarkup(
  <IncludesCard area="North Side" clusterArea={false} canEdit={canEdit} data={answer} error="" rows={[row('Alder - N')]} open setOpen={() => {}} onOpenNucleus={() => {}} onSaved={() => {}} />);

describe('IncludesCard (#550)', () => {
  test('each included nucleus with where it really sits, and those not seen as a count', () => {
    const html = render(true);
    expect(html).toContain('Included · 4');
    expect(html).toMatch(/Alder - N<\/span><span[^>]*>\(in Alder\)/);
    expect(html).toContain('Birch - N');
    expect(html).toMatch(/\(in Elmtown\)/);
    expect(html).toContain('+ 2 you can&#x27;t see');
  });
  test('Change only for someone who may edit the Area', () => {
    expect(render(true)).toContain('>Change</button>');
    expect(render(false)).not.toContain('Change');
  });
  test('Change on an Area that includes nothing yet: what it may add is read when the picker opens', () => {
    const html = renderToStaticMarkup(
      <IncludesCard area="North Side" clusterArea={false} canEdit data={{ includes: { nuclei: [], others: 0, localities: [], counties: [] } }} error="" rows={[]} open={false} setOpen={() => {}}
        onOpenNucleus={() => {}} onSaved={() => {}} />);
    expect(html).toContain('Included · 0');
    expect(html).toContain('>Change</button>');
  });
  test('a failed read shows on a closed card, with Try again, and no count', () => {
    const html = renderToStaticMarkup(
      <IncludesCard area="North Side" clusterArea={false} canEdit data={null} error="Couldn't load what it includes." rows={[]} open={false} setOpen={() => {}}
        onOpenNucleus={() => {}} onSaved={() => {}} onRetry={() => {}} />);
    expect(html).toContain('Couldn&#x27;t load what it includes.');
    expect(html).toContain('>Try again</button>');
    expect(html).not.toContain('Included · 0');
    expect(html).not.toContain('Change');
  });
  test('while it loads, no count', () => {
    const html = renderToStaticMarkup(
      <IncludesCard area="North Side" clusterArea={false} canEdit data={null} error="" rows={[]} open={false} setOpen={() => {}} onOpenNucleus={() => {}} onSaved={() => {}} />);
    expect(html).toContain('Included');
    expect(html).not.toContain('Included · 0');
  });
  // #626: a cluster Area's whole localities, after its nuclei, each with its nuclei and the people in none.
  test('included localities after the nuclei, counted in the title', () => {
    const data = { includes: { ...answer.includes, localities: [{ id: 'l1', name: 'Locality A', nucleusCount: 3, peopleNotInNucleus: 41, byName: true, county: null }] } };
    const html = renderToStaticMarkup(
      <IncludesCard area="North Side" clusterArea canEdit data={data} error="" rows={[row('Alder - N')]} open setOpen={() => {}} onOpenNucleus={() => {}} onSaved={() => {}} />);
    expect(html).toContain('Included · 5');
    expect(html).toMatch(/Locality A<\/div><div[^>]*>3 nuclei · 41 not in a nucleus/);
    expect(html.indexOf('Birch - N')).toBeLessThan(html.indexOf('Locality A'));
  });
  // #631: whole counties before the localities, counted in the title; a locality there only through a county isn't
  // listed on its own (its county's line counts it).
  test('included counties before the localities; localities only by name', () => {
    const loc = (id: string, name: string, byName: boolean, county: string | null) => ({ id, name, nucleusCount: 1, peopleNotInNucleus: 0, byName, county });
    const data = { includes: { ...answer.includes,
      localities: [loc('l1', 'Locality A', true, 'County C'), loc('l2', 'Locality B', false, 'County C')],
      counties: [{ name: 'County C', localityCount: 4 }] } };
    const html = renderToStaticMarkup(
      <IncludesCard area="North Side" clusterArea canEdit data={data} error="" rows={[row('Alder - N')]} open setOpen={() => {}} onOpenNucleus={() => {}} onSaved={() => {}} />);
    expect(html).toContain('Included · 6');
    expect(html).toContain('County C · 4 localities');
    expect(html.indexOf('County C · 4')).toBeLessThan(html.indexOf('Locality A'));
    expect(html).not.toContain('Locality B');
  });
});
