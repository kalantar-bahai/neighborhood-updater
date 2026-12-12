import { describe, expect, test } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { PersonName } from './PersonName';
import { PersonSrpDot } from './SrpBadge';
import { ArchivedTag } from './ArchivedTag';

// #371 (owner): one name with its SRP dot (and Archived tag) wherever a person is listed, so Home search shows the
// same green dot as the People card.
describe('PersonName', () => {
  test('a person in SRP: their name, then the green dot labelled for screen readers', () => {
    const html = renderToStaticMarkup(<PersonName name="Ada Example" inSrp />);
    expect(html).toBe(`Ada Example${renderToStaticMarkup(<PersonSrpDot inSrp />)}`);
    expect(html).toContain('aria-label="In SRP"');
  });
  test('not linked to SRP: the red dot', () => {
    expect(renderToStaticMarkup(<PersonName name="Ada Example" inSrp={false} />)).toContain('aria-label="Not linked to SRP (only in Nucleus Assistant)"');
  });
  test('archived: the same Archived tag as rosters and spaces, after the dot', () => {
    expect(renderToStaticMarkup(<PersonName name="Ada Example" inSrp archived />))
      .toBe(`Ada Example${renderToStaticMarkup(<PersonSrpDot inSrp />)}${renderToStaticMarkup(<ArchivedTag />)}`);
  });
});
