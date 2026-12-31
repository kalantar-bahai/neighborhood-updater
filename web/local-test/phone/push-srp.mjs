// #674: People not in SRP says "Push to SRP" (icon name and tip, the step's question and button).
import { signedIn, settle } from '../browser.mjs';
import { APP_URL } from '../config.mjs';
import { CLUSTER, OTHER_NUCLEUS } from './common.mjs';
const { browser, page } = await signedIn();
let bad = 0;
const ok = (c, m) => { console.log(`${c ? 'ok' : 'FAIL'} ${m}`); if (!c) bad++; };
try {
  await page.request.post(`${APP_URL}/api/person-new`, { data: { cluster: CLUSTER, moveToNucleus: OTHER_NUCLEUS, patch: { firstName: 'Pia', familyName: 'Pushtest', sex: 'FEMALE', birthdate: '1990-05-01' } } });
  await page.goto(`${APP_URL}/admin`); await settle(page);
  const c = page.locator('.card', { has: page.locator('.card-header', { hasText: /not in SRP/i }) }).first();
  await c.locator('.card-header').click(); await settle(page); await page.waitForTimeout(1500);
  const icon = c.getByRole('button', { name: 'Push Pia Pushtest to SRP' });
  ok(await icon.count() === 1, 'icon named "Push Pia Pushtest to SRP"');
  ok(await c.getByRole('button', { name: /^Add .* to SRP$/ }).count() === 0, 'no "Add … to SRP" icon');
  const tip = await icon.getAttribute('title');
  ok(tip === null || tip === 'Push to SRP', `tip: ${tip}`);
  await icon.click(); await page.waitForTimeout(2500);
  const text = await c.innerText();
  console.log('  step: ' + text.split('\n').filter(l => /SRP|Push|need|missing/i.test(l)).slice(0, 6).join(' ⏎ '));
  ok(!/Add to SRP|Add Pia Pushtest to SRP/.test(text), 'no "Add to SRP" words in the card');
  const btn = c.getByRole('button', { name: 'Push to SRP', exact: true });
  ok(await btn.count() === 1, 'the step asks with a Push to SRP button');
  const q = text.split('\n').find(l => /to SRP\?$/.test(l)); ok(q === 'Push Pia Pushtest to SRP?', `question: ${q}`);
  const w = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  ok(w, 'no sideways scroll at phone width');
  await page.screenshot({ path: 'local-test/scratch/push-srp-674.png' });
} finally { await browser.close(); }
console.log(bad ? `${bad} FAIL` : 'all ok');
process.exit(bad ? 1 : 0);
