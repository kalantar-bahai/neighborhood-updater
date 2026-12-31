// #670: on Admin → Roles, each closed row shows its roles line; opening adds the account line, no duplicate.
import { signedIn, settle } from '../browser.mjs';
import { APP_URL } from '../config.mjs';
const { browser, page } = await signedIn();
let bad = 0;
const ok = (c, m) => { console.log(`${c ? 'ok' : 'FAIL'} ${m}`); if (!c) bad++; };
try {
  await page.goto(`${APP_URL}/admin`); await settle(page);
  const c = page.locator('.card', { has: page.locator('.card-header', { hasText: /^\W*Roles/i }) }).first();
  await c.locator('.card-header').click(); await settle(page); await page.waitForTimeout(1500);
  const twisties = c.locator('button[aria-expanded][aria-label$=": account"]');
  const n = await twisties.count();
  ok(n > 0, `rows: ${n}`);
  const rows = await twisties.evaluateAll(bs => bs.map(b => {
    const row = b.closest('.person-icon-row')?.parentElement ?? b.parentElement?.parentElement?.parentElement;
    return { label: b.getAttribute('aria-label'), open: b.getAttribute('aria-expanded'), text: row?.innerText ?? '' };
  }));
  const closed = rows.filter(r => r.open === 'false');
  ok(closed.length === n, 'all rows start closed');
  ok(closed.every(r => r.text.split('\n').length >= 2), 'every closed row has a line under the name');
  const withRole = closed.filter(r => / at /.test(r.text));
  ok(withRole.length > 0, `closed rows showing "<role> at <place>": ${withRole.length}`);
  console.log(closed.slice(0, 6).map(r => '  ' + r.text.replace(/\n/g, ' ⏎ ')).join('\n'));
  const ben = c.getByRole('button', { name: 'Ben Example: account' });
  const benRow = ben.locator('xpath=ancestor::div[2]');
  const before = await benRow.innerText();
  ok(/ at /.test(before), `Ben closed: ${before.replace(/\n/g, ' ⏎ ')}`);
  await ben.click(); await page.waitForTimeout(600);
  const after = await benRow.innerText();
  console.log('  Ben open: ' + after.replace(/\n/g, ' ⏎ '));
  const roleLine = before.split('\n').find(l => / at /.test(l));
  ok(after.split('\n').filter(l => l === roleLine).length === 1, 'open row shows the roles line once');
  ok(after.split('\n').length >= before.split('\n').length, 'open row adds lines (account line) when there is one');
  // The roles line keeps its ellipsis on a phone.
  const over = await c.evaluate(el => [...el.querySelectorAll('div,span')].filter(e => getComputedStyle(e).textOverflow === 'ellipsis' && e.scrollWidth > e.clientWidth + 1).length);
  console.log(`  ellipsized lines now: ${over}`);
  const w = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  ok(w, 'no sideways scroll at phone width');
  await page.screenshot({ path: 'local-test/scratch/roles-line-670.png', fullPage: false });
} finally { await browser.close(); }
console.log(bad ? `${bad} FAIL` : 'all ok');
process.exit(bad ? 1 : 0);
