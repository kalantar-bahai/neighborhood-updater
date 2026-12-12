import { describe, expect, test } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { HideDialog } from './PersonDialogs';

// #392 review: the Hide confirm keeps "… hiding keeps the role." where the roles are known.
describe('HideDialog', () => {
  test('says the roles they keep, when given', () => {
    const html = renderToStaticMarkup(<HideDialog name="Ana Example" individualId="p1" nucleus="Birchfield"
      rolesLine="Ana Example is Contact here; hiding keeps the role." onDone={() => {}} onClose={() => {}} />);
    expect(html).toContain('Hide Ana Example from Birchfield?');
    expect(html).toContain('Ana Example is Contact here; hiding keeps the role.');
  });
  test('without roles, no such line', () => {
    expect(renderToStaticMarkup(<HideDialog name="Ana Example" individualId="p1" nucleus="Birchfield" onDone={() => {}} onClose={() => {}} />))
      .not.toContain('hiding keeps');
  });
});
