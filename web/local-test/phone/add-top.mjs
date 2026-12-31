// #664 (Q312 A): + Add's choices and one button first; the move inline; one tap adds or moves. Phone size, local stack.
import { signedIn, settle, SIZES, card } from '../browser.mjs';
import { APP_URL } from '../config.mjs';
import { OUT, NUCLEUS, OTHER_NUCLEUS, peopleCard } from './common.mjs';
const { browser, page, errors } = await signedIn(SIZES.phone);
const ok = (n, c, x = '') => console.log(`${c ? 'ok  ' : 'FAIL'} ${n}${x ? ` (${x})` : ''}`);
const sent = [];
page.on('request', r => { if (r.method() !== 'GET' && r.url().includes('/api/')) sent.push(`${r.method()} ${new URL(r.url()).pathname} ${r.postData() ?? ''}`); });
const rows = (await (await page.request.get(APP_URL + '/api/initial-data')).json()).rows;
const idOf = n => rows.find(r => r.nucleus === n).id;
const peopleAt = async n => (await (await page.request.get(`${APP_URL}/api/people?nucleus=${encodeURIComponent(n)}`)).json()).people;

async function pick(nucleus, who) {
  await page.goto(`${APP_URL}/?nucleus=${idOf(nucleus)}`); await settle(page); await page.waitForTimeout(1500);
  const people = await peopleCard(page, card);
  if (!(await people.locator('input[placeholder^="Search names"]').count())) await people.locator('.card-header').click({ position: { x: 12, y: 12 } });
  await page.waitForTimeout(500);
  await page.evaluate(() => {
    const box = document.querySelector('input[placeholder^="Search names"]');
    [...document.querySelectorAll('button')].find(b => b.textContent?.trim() === '+ Add' && box && (box.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING))?.click();
  });
  await page.getByLabel('Find a person').fill(who.split(' ')[0]); await page.waitForTimeout(1500);
  sent.length = 0;
  await page.getByRole('button', { name: new RegExp(`^${who}`) }).first().click();
  const panel = page.locator('.pd-panel').filter({ hasText: 'In this nucleus' }).or(page.locator('.pd-panel').filter({ has: page.getByRole('button', { name: 'Close' }) })).first();
  await panel.waitFor();
  return panel;
}
// The section right under the header, at once (nothing above it loads late).
const firstIsSection = panel => panel.evaluate(p => { const h = p.querySelector('.pd-header'); return h?.nextElementSibling?.classList.contains('pd-section') ?? false; });

try {
  // 1. Fern: no nucleus. Cedar Walk.
  let panel = await pick(OTHER_NUCLEUS, 'Fern Example');
  ok('no nucleus: the section is first, under the header', await firstIsSection(panel));
  const resident = panel.getByRole('checkbox', { name: /Resident/ });
  if (!(await resident.isChecked())) await resident.check();
  let button = panel.getByRole('button', { name: /^(Move here|Add|Move all \d+ people)$/ });
  ok('no nucleus: "Move here", Lives in shown, no Save', (await button.innerText()) === 'Move here' && (await panel.innerText()).includes('Lives in:') && await panel.getByRole('button', { name: 'Save' }).count() === 0, await button.innerText());
  ok('no nucleus: 44px button', (await button.boundingBox()).height >= 44);
  await page.screenshot({ path: `${OUT}/add-top-fern.png` });
  await button.click();
  await page.waitForTimeout(3000); await settle(page);
  ok('no nucleus: one move, no confirm box', sent.filter(s => s.includes('/api/move')).length === 1, sent.join(' ; '));
  ok('no nucleus: now resident in Cedar Walk', (await peopleAt(OTHER_NUCLEUS)).some(p => p.name === 'Fern Example' && p.isResident));

  // Stability: the button doesn't move while Activities and Notes load (picked again, measured at once and later).
  // 2. Ben: Maple Court, accompanier there, household of 2. Cedar Walk.
  panel = await pick(OTHER_NUCLEUS, 'Ben Example');
  ok('elsewhere: the section is first', await firstIsSection(panel));
  const r2 = panel.getByRole('checkbox', { name: /Resident/ });
  if (!(await r2.isChecked())) await r2.check();
  button = panel.getByRole('button', { name: /^(Move here|Add|Move all \d+ people)$/ });
  const early = (await button.boundingBox()).y;
  ok('household: "Move all 2 people"', (await button.innerText()) === 'Move all 2 people', await button.innerText());
  await r2.uncheck();
  ok('Resident unticked: "Add", no move lines', (await button.innerText()) === 'Add' && !(await panel.innerText()).includes('Lives in:'));
  await r2.check();
  await page.waitForTimeout(2500);
  const text = await panel.innerText();
  ok('elsewhere: Lives in, their roles at Maple Court, the household note', text.includes('Lives in:') && /Maple Court/.test(text) && /Ada/.test(text), text.replace(/\s+/g, ' ').slice(0, 300));
  const later = (await button.boundingBox()).y;
  ok('the button stays put while their roles, Activities and Notes load', Math.abs(later - early) < 1, `${early} → ${later}`);
  await page.screenshot({ path: `${OUT}/add-top-ben.png`, fullPage: true });
  await button.click();
  await page.waitForTimeout(3000); await settle(page);
  ok('elsewhere: one move, roles at Maple Court kept (no role cleared there)', sent.filter(s => s.includes('/api/move')).length === 1 && !sent.some(s => /roles|workers/.test(s) && s.includes(NUCLEUS) && s.includes('false')), sent.join(' ; '));

  // 3. A Network page: no Resident, roles only. Gil.
  const onNet = new Set((await peopleAt('Example Network')).map(p => p.name));
  const netWho = ['Gil Example', 'Hal Example', 'Lou Example', 'Cara Example', 'Fern Example'].find(n => !onNet.has(n));
  console.log('network list', [...onNet].join(', '), '→ picking', netWho);
  panel = await pick('Example Network', netWho);
  ok('network: the section is first', await firstIsSection(panel));
  const boxes = panel.getByRole('checkbox');
  console.log('network boxes', await boxes.count(), (await panel.innerText()).replace(/\s+/g, ' ').slice(0, 200));
  if (await boxes.count() && !(await boxes.first().isChecked())) await boxes.first().check();
  button = panel.getByRole('button', { name: /^(Move here|Add|Move all \d+ people)$/ });
  ok('network: "Add"', (await button.innerText()) === 'Add', await button.innerText());
  await button.click();
  await page.waitForTimeout(2500); await settle(page);
  ok('network: a role written, no move', sent.length > 0 && !sent.some(s => s.includes('/api/move')), sent.join(' ; '));
  ok('network: listed now', (await peopleAt('Example Network')).some(p => p.name === netWho));

  // Someone already listed keeps Save (not changed).
  await page.goto(`${APP_URL}/?nucleus=${idOf(OTHER_NUCLEUS)}`); await settle(page); await page.waitForTimeout(1500);
  await page.getByText('Dev Example').first().click(); await page.waitForTimeout(1500);
  ok('listed person: no Save (#666)', await page.getByRole('button', { name: 'Save' }).count() === 0);
  console.log('wide:', await page.evaluate(() => document.documentElement.scrollWidth > innerWidth));
  console.log('errors:', errors.filter(e => !/session-token|dev-browser/.test(e)).slice(0, 5));
} finally { await browser.close(); }
