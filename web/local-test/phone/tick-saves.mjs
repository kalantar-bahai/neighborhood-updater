// #666 (Q313 A): someone listed: each tick saves on tap (one write), no Save/Cancel; Resident asks the move. Phone size.
import { signedIn, settle, SIZES, card } from '../browser.mjs';
import { APP_URL } from '../config.mjs';
import { OUT, CLUSTER, NUCLEUS, peopleCard } from './common.mjs';
const { browser, page, errors } = await signedIn(SIZES.phone);
const ok = (n, c, x = '') => console.log(`${c ? 'ok  ' : 'FAIL'} ${n}${x ? ` (${x})` : ''}`);
const sent = [];
page.on('request', r => { if (r.method() !== 'GET' && r.url().includes('/api/')) sent.push(`${r.method()} ${new URL(r.url()).pathname} ${(r.postData() ?? '').slice(0, 90)}`); });
const N = NUCLEUS;
const rows = (await (await page.request.get(APP_URL + '/api/initial-data')).json()).rows;
const peopleAt = async () => (await (await page.request.get(`${APP_URL}/api/people?nucleus=${encodeURIComponent(N)}`)).json()).people;
async function open(name) {
  await page.goto(`${APP_URL}/?nucleus=${rows.find(r => r.nucleus === N).id}`); await settle(page); await page.waitForTimeout(1500);
  const people = await peopleCard(page, card);
  await people.getByText(name, { exact: true }).first().click(); await page.waitForTimeout(2500);
  return page.locator('.pd-panel').filter({ hasText: 'In this nucleus' }).first();
}
const box = (panel, label) => panel.locator('label', { hasText: label }).locator('input[type=checkbox]');
try {
  // A made-up resident of its own, so the run never depends on who an earlier script moved, hid or gave roles.
  const tag = process.argv[2] ?? String(Date.now() % 100000);
  await page.request.post(`${APP_URL}/api/person-new`, { data: { cluster: CLUSTER, moveToNucleus: N, patch: { firstName: 'Tia', familyName: `Ticksave${tag}` } } });
  const before = await peopleAt();
  console.log('people', before.map(p => `${p.name}${p.isResident ? '🏠' : ''}[${p.roles}]`).join(' '));
  // Not someone hidden here: the card lists them only under Hidden.
  const shown = before.filter(p => !p.hidden);
  const who = shown.find(p => p.name === `Tia Ticksave${tag}`);
  const hasContact = before.some(p => p.roles.includes('contact'));
  // Just looking: no buttons, nothing sent.
  let panel = await open(who.name);
  sent.length = 0;
  await page.waitForTimeout(1500);
  const buttons = await panel.locator('.pd-section').filter({ hasText: 'In this nucleus' }).getByRole('button').allInnerTexts();
  ok('looking: no Save or Cancel, nothing sent', !buttons.some(b => /^(Save|Cancel)$/.test(b)) && sent.length === 0, `${buttons.join('|')} / ${sent.join(' ; ')}`);
  await page.screenshot({ path: `${OUT}/tick-look.png` });
  // Tick and untick a role: one write each, "✓ saved".
  const promo = box(panel, 'Promoting');
  await promo.check(); await page.waitForTimeout(2000);
  ok('tick: one write, ✓ saved', sent.length === 1 && (await panel.innerText()).includes('✓ saved') && await promo.isChecked(), sent.join(' ; '));
  const r = page.locator('.pd-panel label', { hasText: 'Promoting' });
  ok('tick rows at the old spacing (#668: about 20px, as before #667)', ((await r.boundingBox())?.height ?? 99) < 30, String((await r.boundingBox())?.height));
  await panel.screenshot({ path: `${OUT}/tick-rows-668.png` });
  ok('saved here', (await peopleAt()).find(p => p.id === who.id).roles.includes('promoter'));
  sent.length = 0;
  await promo.uncheck(); await page.waitForTimeout(2000);
  ok('untick: one write', sent.length === 1 && !(await promo.isChecked()), sent.join(' ; '));
  ok('removed here', !(await peopleAt()).find(p => p.id === who.id).roles.includes('promoter'));
  // Replace a Contact: say no, the tick goes back, nothing sent.
  if (!hasContact) {
    // Make someone else listed here the Contact first (no one holds it: no confirm), then come back.
    const other = shown.find(p => p.id !== who.id);
    const them = await open(other.name);
    await box(them, 'Contact').check(); await page.waitForTimeout(2000);
    ok(`${other.name} made Contact (setup)`, (await peopleAt()).find(p => p.id === other.id).roles.includes('contact'));
    panel = await open(who.name);
  }
  {
    sent.length = 0;
    let asked = '';
    page.once('dialog', d => { asked = d.message(); d.dismiss(); });
    await box(panel, 'Contact').click(); await page.waitForTimeout(1000);
    ok('replace Contact: asked; no puts the tick back; nothing sent', /replaces/.test(asked) && !(await box(panel, 'Contact').isChecked()) && sent.length === 0, `${asked} / ${sent.join(' ; ')}`);
  }
  // Untick Resident: the move with Move and Cancel; Cancel re-ticks and sends nothing.
  sent.length = 0;
  const res = box(panel, 'Resident');
  await res.uncheck(); await page.waitForTimeout(800);
  const mv = panel.getByRole('button', { name: /^Move/ });
  ok('untick Resident: Move and Cancel show', await mv.count() === 1 && await panel.getByRole('button', { name: 'Cancel' }).count() === 1, await mv.innerText().catch(() => ''));
  await page.screenshot({ path: `${OUT}/tick-move.png` });
  await panel.getByRole('button', { name: 'Cancel' }).click(); await page.waitForTimeout(800);
  ok('Cancel: Resident ticked again, nothing sent, no buttons', await res.isChecked() && sent.length === 0 && await panel.getByRole('button', { name: /^(Move|Cancel)/ }).count() === 0, sent.join(' ; '));
  // Close by the name.
  await panel.locator('.pd-header').click(); await page.waitForTimeout(800);
  ok('the name closes it', await page.locator('.pd-panel').filter({ hasText: 'In this nucleus' }).count() === 0);
  console.log('wide:', await page.evaluate(() => document.documentElement.scrollWidth > innerWidth));
  console.log('errors:', errors.filter(e => !/session-token|dev-browser/.test(e)).slice(0, 5));
} finally { await browser.close(); }
