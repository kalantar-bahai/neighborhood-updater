// #680: ticking a role must not move the ticks (Q312). The person has an email: as an Administrator, with the People
// list scrolled to its end, that is when the ticks were seen to move 12px. Measures the header's parts before and after a tick, phone size.
//   node icon-line.mjs <tag> [measure]
import { signedIn, settle, SIZES, card } from '../browser.mjs';
import { APP_URL } from '../config.mjs';
import { OUT, CLUSTER, NUCLEUS, peopleCard } from './common.mjs';
const [tag = 'a', mode = ''] = process.argv.slice(2);
const { browser, page, errors } = await signedIn(SIZES.phone);
let bad = 0;
const ok = (m, c, x = '') => { console.log(`${c ? 'ok  ' : 'FAIL'} ${m}${x ? ` (${x})` : ''}`); if (!c) bad++; };
const wait = ms => page.waitForTimeout(ms);
try {
  const CL = CLUSTER, N = NUCLEUS, name = `Ida Iconline${tag}`;
  await page.request.post(`${APP_URL}/api/person-new`, { data: { cluster: CL, moveToNucleus: N, patch: { firstName: 'Ida', familyName: `Iconline${tag}`, emails: [`ida${tag}@example.org`] } } });
  const nid = (await (await page.request.get(APP_URL + '/api/initial-data')).json()).rows.find(r => r.nucleus === N).id;
  await page.goto(`${APP_URL}/?nucleus=${nid}`); await settle(page); await wait(1500);
  await (await peopleCard(page, card)).getByText(name, { exact: true }).first().click(); await wait(2500);
  const panel = page.locator('.pd-panel').filter({ hasText: 'In this nucleus' }).first();
  const top = l => l.evaluate(e => e.getBoundingClientRect().top + window.scrollY);
  const first = panel.locator('label:has(input[type=checkbox])').first();
  // Every element above the ticks with its height, to see which one grows.
  const sizes = () => panel.evaluate(p => [...p.querySelectorAll('*')].filter(e => e.children.length < 8 && e.getBoundingClientRect().height > 0)
    .slice(0, 40).map(e => `${e.tagName.toLowerCase()}${e.className && typeof e.className === 'string' ? '.' + e.className.split(' ')[0] : ''}:${Math.round(e.getBoundingClientRect().height)}:${(e.textContent ?? '').slice(0, 12).replace(/\s+/g, ' ')}`));
  const s0 = mode === 'measure' ? await sizes() : [];
  const icons0 = await panel.evaluate(p => p.innerText.split('\n').slice(0, 4).join(' '));
  const y0 = await top(first);
  for (const [role, label] of [['Promoting', 'promoter'], ['Accompanying', 'accompanier']]) {
    const before = await top(first);
    await panel.locator('label', { hasText: role }).locator('input').check(); await wait(3000);
    ok(`tick ${role} (${label}): the ticks did not move`, Math.abs((await top(first)) - before) < 1, `${before} → ${await top(first)}`);
  }
  if (mode === 'measure') {
    const s1 = await sizes();
    s0.forEach((x, i) => { if (x !== s1[i]) console.log('   ', x, '→', s1[i]); });
  }
  for (const role of ['Accompanying', 'Promoting']) {
    const before = await top(first);
    await panel.locator('label', { hasText: role }).locator('input').uncheck(); await wait(3000);
    ok(`untick ${role}: the ticks did not move`, Math.abs((await top(first)) - before) < 1, `${before} → ${await top(first)}`);
  }
  ok('back where it began', Math.abs((await top(first)) - y0) < 1, `${y0} → ${await top(first)} | ${icons0}`);
  await panel.screenshot({ path: `${OUT}/icon-line-${tag}.png` });
  ok('no page errors', errors.length === 0, errors.join(' ; '));
} finally { await browser.close(); }
console.log(bad ? `${bad} FAIL` : 'all ok');
process.exit(bad ? 1 : 0);
