// #679: "Merge with…" asks /api/admin/merge?can=1; a non-Administrator gets a 200 no, never a 403. Phone size.
//   node can-merge.mjs <admin|cso>
import { signedIn, settle, SIZES, card } from '../browser.mjs';
import { APP_URL } from '../config.mjs';
import { OUT, NUCLEUS, peopleCard } from './common.mjs';
const [who = 'admin'] = process.argv.slice(2);
const { browser, page, errors } = await signedIn(SIZES.phone);
let bad = 0;
const ok = (m, c, x = '') => { console.log(`${c ? 'ok  ' : 'FAIL'} ${m}${x ? ` (${x})` : ''}`); if (!c) bad++; };
const asks = [];
page.on('response', r => { if (r.url().includes('/api/admin/merge')) asks.push(`${r.status()} ${new URL(r.url()).search}`); });
const wait = ms => page.waitForTimeout(ms);
try {
  const nid = (await (await page.request.get(APP_URL + '/api/initial-data')).json()).rows.find(r => r.nucleus === NUCLEUS).id;
  await page.goto(`${APP_URL}/?nucleus=${nid}`); await settle(page); await wait(1500);
  await (await peopleCard(page, card)).getByText('Ben Example', { exact: true }).first().click(); await wait(2500);
  const panel = page.locator('.pd-panel').first();
  await panel.getByRole('button', { name: /⋯|More/ }).first().click(); await wait(800);
  const hasMerge = (await page.getByText('Merge with…').count()) > 0;
  ok(`${who}: Merge with… ${who === 'admin' ? 'shown' : 'not shown'}`, who === 'admin' ? hasMerge : !hasMerge);
  await page.screenshot({ path: `${OUT}/can-merge-${who}.png` });
  if (who !== 'admin') { await page.goto(`${APP_URL}/admin`); await settle(page); await wait(2000); }
  ok('asked only with can=1, each a 200', asks.length > 0 && asks.every(a => a === '200 ?can=1'), asks.join(' ; '));
  ok('no page errors', errors.length === 0, errors.join(' ; '));
} finally { await browser.close(); }
console.log(bad ? `${bad} FAIL` : 'all ok');
process.exit(bad ? 1 : 0);
