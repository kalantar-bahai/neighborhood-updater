import { describe, expect, test } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';

// #643 (owner: same thing, same code): the nucleus page's delete is activity-ui's DeleteZone, as an activity's is (#637),
// with the nucleus's own notice (its SRP state and included nuclei) and the same conditions.
describe('the nucleus delete is DeleteZone (#643)', () => {
  const src = readFileSync(new URL('./DetailView.tsx', import.meta.url), 'utf8');
  test("DeleteZone with the nucleus's name, notice and label, when canDelete", () => {
    expect(src).toMatch(/\{permissions\.canDelete && \(\s*<DeleteZone name=\{row\.nucleus\} notice=\{deleteNotice\(srpState === 'IN_SRP', childCount > 0\)\} buttonLabel="Delete nucleus"/);
    expect(src).toMatch(/busy=\{deleting\} error=\{deleteError\} onDelete=\{\(\) => void deleteNucleus\(\)\}/);
  });
  test('its own card and typed-name state are gone', () => {
    expect(existsSync(new URL('./detail/DangerZoneCard.tsx', import.meta.url))).toBe(false);
    expect(src).not.toMatch(/deleteInput|dangerOpen|DangerZoneCard/);
  });
});
