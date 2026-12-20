import { describe, expect, test } from 'vitest';
import { readFileSync } from 'node:fs';

const src = (f: string) => readFileSync(new URL(f, import.meta.url), 'utf8');

// Owner 2026-12-14: "by default, on the admin page, let's have all the cards closed."
describe('Admin cards start closed', () => {
  const cards = [...src('./ClusterCards.tsx').matchAll(/<(\w+Card) (?:cluster|ref|list)=/g)].map(m => m[1]);
  test('the cards are found', () => expect(cards.length).toBeGreaterThanOrEqual(9));
  test.each(cards)('%s starts closed', card => {
    const s = src(`./${card}.tsx`);
    const init = s.match(/const \[open, setOpen\] = useState\(([^;]*?)\);/)?.[1];
    // Its list and open state are in ClusterCards, as a finished read opens it (#488).
    if (card === 'SrpLeftOutCard') { expect(src('./ClusterCards.tsx')).toContain('const [open, setOpen] = useState(false);'); return; }
    // Activities not linked opens only when a link names one of its activities.
    if (card === 'ActivityLinksCard') expect(init).toBe('() => activityInAddress(cluster) !== null');
    else expect(init, card).toBe('false');
  });
  test('Roles reads nothing until it is opened', () => {
    const s = src('./RolesCard.tsx');
    for (const m of s.matchAll(/useClusterList<\w+>\(([\s\S]*?)\);/g)) expect(m[1]).toMatch(/, opened$/);
    expect(s).toContain('<RolesList cluster={cluster} active={opened}');
    const list = src('./RolesList.tsx');
    expect(list).toMatch(/useEffect\(\(\) => \{\n    if \(!active\) return;\n    let live = true;\n    void adminRead\(`\/api\/admin\/places/);
  });
});
