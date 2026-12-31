// #673 (Q314) at phone size. Run as Administrator with `admin`, then as a CSO and an ATC (as-role.mjs):
//   node invite-step.mjs <tag> [admin]   tag names the people made (so runs don't clash); admin: also Admin → Roles.
// 1. Ticks: Accompanying to someone with no login → the step under the whole tick list, headed with the role; the ticks
//    don't move. Defer → the grey line. 2. Promoting → no step. 3. Manage access: a role it offers → the step.
// 4. (admin) Admin → Roles: Invitation Deferred lists the deferred one; Any role with access + No account + None lists
//    only people who could be invited; closed rows keep their height.
import { signedIn, settle, SIZES, card } from '../browser.mjs';
import { APP_URL } from '../config.mjs';
import { OUT, CLUSTER, NUCLEUS, peopleCard } from './common.mjs';
const [tag = 'a', mode = ''] = process.argv.slice(2);
const N = NUCLEUS;
const { browser, page, errors } = await signedIn(SIZES.phone);
let bad = 0;
const ok = (m, c, x = '') => { console.log(`${c ? 'ok  ' : 'FAIL'} ${m}${x ? ` (${x})` : ''}`); if (!c) bad++; };
const wait = ms => page.waitForTimeout(ms);
const make = async first => (await (await page.request.post(`${APP_URL}/api/person-new`, { data: { cluster: CLUSTER, moveToNucleus: N, patch: { firstName: first, familyName: `Invitee${tag}`, emails: [`${first.toLowerCase()}${tag}@example.org`] } } })).json()).details?.individual;
try {
  const init = await (await page.request.get(APP_URL + '/api/initial-data')).json();
  const nid = init.rows.find(r => r.nucleus === N).id;
  const ivy = await make('Ivy'); const pia = await make('Pia'); const abe = await make('Abe');
  ok('made three people with no login', !!(ivy && pia && abe));
  const open = async name => {
    await page.goto(`${APP_URL}/?nucleus=${nid}`); await settle(page); await wait(1500);
    await (await peopleCard(page, card)).getByText(name, { exact: true }).first().click(); await wait(2500);
    return page.locator('.pd-panel').filter({ hasText: 'In this nucleus' }).first();
  };
  const box = (panel, label) => panel.locator('label', { hasText: label }).locator('input[type=checkbox]');

  // 1. Accompanying → the step, under the whole tick list.
  let panel = await open(`Ivy Invitee${tag}`);
  const labels = panel.locator('label:has(input[type=checkbox])');
  const pageY = async l => l.evaluate(e => e.getBoundingClientRect().top + window.scrollY);
  await wait(1500);
  const lastBefore = { y: await pageY(labels.last()) };
  const firstBefore = await pageY(labels.first());
  const head = async () => (await panel.innerText()).split('\n').slice(0, 6).join(' ⏎ ');
  console.log('    above, before:', await head());
  await box(panel, 'Accompanying').check(); await wait(3500);
  console.log('    above, after: ', await head());
  const text = await panel.innerText();
  ok('step heading names the role', text.includes(`Accompanying: invite Ivy to sign in?`), text.split('\n').filter(l => /invite/i.test(l)).join(' | '));
  const lastAfter = { y: await pageY(labels.last()) };
  const firstAfter = await pageY(labels.first());
  ok('the ticks did not move (page position)', Math.abs(lastAfter.y - lastBefore.y) < 1 && Math.abs(firstAfter - firstBefore) < 1, `first ${firstBefore} → ${firstAfter}, last ${lastBefore.y} → ${lastAfter.y}`);
  const heading = panel.getByText('Accompanying: invite Ivy to sign in?');
  ok('the step is under the last tick', (await pageY(heading)) > lastAfter.y);
  const email = panel.getByLabel('Email');
  ok('email prefilled', (await email.inputValue()) === `ivy${tag}@example.org`, await email.inputValue());
  const defer = panel.getByRole('button', { name: 'Defer' });
  const invite = panel.getByRole('button', { name: 'Invite', exact: true });
  ok('Invite and Defer are 44px', ((await defer.boundingBox())?.height ?? 0) >= 44 && ((await invite.boundingBox())?.height ?? 0) >= 44);
  await page.screenshot({ path: `${OUT}/invite-step-${tag}.png` });
  await defer.click(); await wait(2500);
  const after = await panel.innerText();
  ok('Defer → the grey line', /invitation deferred \w{3} \d{1,2}, \d{4} · Invite/.test(after), after.split('\n').filter(l => /deferred/.test(l)).join(' | '));
  await page.screenshot({ path: `${OUT}/invite-deferred-${tag}.png` });

  // 2. Promoting → no step.
  panel = await open(`Pia Invitee${tag}`);
  await box(panel, 'Promoting').check(); await wait(3500);
  ok('Promoting: no step', !(await panel.innerText()).includes('sign in?'));

  // 3. Manage access: Accompanying and Contact for anyone who may give roles here; ABM assistant only where the viewer may
  // give it (an Administrator, a CSO; an ATC may not). The extra role it gives → the step, headed with that role.
  await page.goto(`${APP_URL}/?nucleus=${nid}`); await settle(page); await wait(1500);
  const ma = card(page, 'Manage Access').first();
  if (await ma.count()) {
    if (!(await ma.locator('select').count())) { await ma.locator('.card-header').click(); await wait(2000); }
    const opts = await ma.locator('select').first().locator('option').allInnerTexts();
    ok('Manage access offers Accompanying and Contact', ['Accompanying', 'Contact'].every(o => opts.includes(o)), opts.join('|'));
    if (mode === 'admin') ok('Manage access offers ABM assistant', opts.includes('ABM assistant'), opts.join('|'));
    const give = opts.includes('ABM assistant') ? 'ABM assistant' : opts.find(o => !['Accompanying', 'Contact'].includes(o) && o.trim());
    await ma.locator('select').first().selectOption({ label: give });
    await ma.locator('input[type=text], input:not([type])').first().fill(`Abe Invitee${tag}`); await wait(2000);
    await ma.locator('input[type=text], input:not([type])').first().press('Enter'); await wait(4000);
    const t = await ma.innerText();
    ok(`Manage access: the step for ${give}`, t.includes(`${give}: invite Abe to sign in?`), t.split('\n').filter(l => /invite/i.test(l)).join(' | '));
    await ma.screenshot({ path: `${OUT}/invite-manage-${tag}.png` });
  } else ok('Manage access card shown', false);

  // 4. Admin → Roles (Administrators and CSOs).
  if (mode === 'admin') {
    await page.goto(`${APP_URL}/admin`); await settle(page);
    const c = page.locator('.card', { has: page.locator('.card-header', { hasText: /^\W*Roles/i }) }).first();
    await c.locator('.card-header').click(); await settle(page); await wait(1500);
    const rowH = async () => c.locator('button[aria-label$=": account"]').evaluateAll(bs => bs.map(b => Math.round((b.closest('div')?.parentElement?.getBoundingClientRect().height) ?? 0)));
    const h0 = await rowH();
    const pick = async (label, option) => { await c.getByLabel(label).selectOption({ label: option }); await wait(2000); };
    await pick('Filter by invitation', 'Deferred');
    const deferred = await c.innerText();
    ok('Invitation → Deferred lists Ivy', deferred.includes(`Ivy Invitee${tag}`), deferred.split('\n').filter(l => /Invitee/.test(l)).join(' | '));
    await pick('Filter by invitation', 'None'); await pick('Filter by role', 'Any role with access'); await pick('Filter by account', 'No account');
    const names = (await c.locator('button[aria-label$=": account"]').evaluateAll(bs => bs.map(b => b.getAttribute('aria-label').replace(/: account$/, ''))));
    ok('could-be-invited lists Abe, not Ivy (deferred) or Pia (no access role)', names.includes(`Abe Invitee${tag}`) && !names.includes(`Ivy Invitee${tag}`) && !names.includes(`Pia Invitee${tag}`), names.join(', '));
    const h1 = await rowH();
    ok('closed rows keep their height', h1.every(h => h0.includes(h) || h <= Math.max(...h0)), `${[...new Set(h0)]} / ${[...new Set(h1)]}`);
    await page.screenshot({ path: `${OUT}/invite-admin-${tag}.png` });
  }
  ok('no page errors', errors.length === 0, errors.join(' ; '));
} finally { await browser.close(); }
console.log(bad ? `${bad} FAIL` : 'all ok');
process.exit(bad ? 1 : 0);
