import { describe, expect, test } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import PersonChoice from './PersonChoice';
import { PersonName } from './PersonName';

// #371: every person picker draws the name with PersonName, so the SRP dot sits right after it, as in every list.
describe('PersonChoice', () => {
  test('name, its SRP dot, then the age; the place under it', () => {
    const html = renderToStaticMarkup(<PersonChoice name="Ada Example" inSrp ageCategory="ADULT" address={null} place="Testville" />);
    expect(html).toContain(`${renderToStaticMarkup(<PersonName name="Ada Example" inSrp />)} (Adult)`);
    expect(html).toContain('Testville');
  });
  test('the red dot for someone not linked to SRP', () => {
    expect(renderToStaticMarkup(<PersonChoice name="Ada Example" inSrp={false} ageCategory={null} address={null} place={null} />))
      .toContain('aria-label="Not linked to SRP (only in Nucleus Assistant)"');
  });
});
