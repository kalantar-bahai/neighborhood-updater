import { describe, expect, test } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { ListField, rowInputId } from './ListField';

const render = (bad?: { row: number; error: string } | null) => renderToStaticMarkup(
  <ListField name="phones" type="tel" label="Phone" values={['919-555-0100', '555*0142']} disabled={false}
    addLabel="+ Add phone" removeLabel="Remove phone" inputStyle={{}} bad={bad} onChange={() => {}} />);

describe('ListField (#547)', () => {
  test('a refused phone shows its words under that row, kept as typed', () => {
    const html = render({ row: 1, error: 'Only digits, spaces, - ( ) and + are allowed.' });
    const second = html.indexOf('value="555*0142"');
    const words = html.indexOf('Only digits, spaces, - ( ) and + are allowed.');
    expect(second).toBeGreaterThan(-1);
    expect(words).toBeGreaterThan(second);
    expect(words).toBeLessThan(html.indexOf('+ Add phone'));
    expect(html).toContain(`id="${rowInputId('phones', 1)}"`);
    expect(html).toMatch(/aria-invalid="true" aria-describedby="person-edit-phones-1-note"/);
    expect(html.match(/aria-invalid/g)).toHaveLength(1);
  });
  test('no refusal, no words', () => {
    expect(render(null)).not.toContain('aria-invalid');
    expect(rowInputId('phones', 0)).toBe('person-edit-phones');
  });
});
