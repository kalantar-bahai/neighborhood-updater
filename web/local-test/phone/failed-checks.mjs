// #684 (Q310): Admin → "People we couldn't read from SRP", phone size. Run as a CSO (as-role.mjs CSO) and as an
// Administrator. The local data has nobody whose check failed, so after one real read of the list (the route and
// cluster-notebook's srpFailedChecks agree), the list and the person check are mocked; nothing reaches SRP.
//   node local-test/phone/failed-checks.mjs [failed|reload]   failed: the check fails again (the row comes back), else it
//   reads; reload: Admin is reloaded while the check runs, and the row must still be there, waiting
import { signedIn, settle, SIZES, card } from '../browser.mjs';
import { APP_URL } from '../config.mjs';
import { OUT, CLUSTER, ok, done } from './common.mjs';

const again = process.argv[2] === 'failed';
const reload = process.argv[2] === 'reload';
let hold = reload; // the check runs until the page has been reloaded
const { browser, page, errors } = await signedIn(SIZES.phone);
const wait = ms => page.waitForTimeout(ms);
try {
  const real = await page.request.get(`${APP_URL}/api/admin/srp-failed-checks?cluster=${encodeURIComponent(CLUSTER)}`);
  const realBody = await real.json();
  ok('real read: 200 with a list', real.status() === 200 && Array.isArray(realBody.people), `${real.status()} ${JSON.stringify(realBody).slice(0, 120)}`);

  // Made-up rows (the seed's people, by their ids from the real People list of the cluster's first nucleus).
  const nid = (await (await page.request.get(APP_URL + '/api/initial-data')).json()).rows[0];
  const people = (await (await page.request.get(`${APP_URL}/api/people?nucleus=${encodeURIComponent(nid.nucleus)}`)).json()).people.slice(0, 2);
  const summary = p => ({ id: p.id, firstName: p.name.split(' ')[0], familyName: p.name.split(' ').slice(1).join(' '), middleNames: null, nickname: null, inSrp: true, place: null, placeSync: null });
  let rows = [
    { person: summary(people[0]), failedAt: '2026-12-30T10:00:00Z', reason: "SRP didn't answer", errorKind: 'TIMEOUT', errorDetail: 'read timed out after 30 s', retryAfter: null },
    { person: summary(people[1]), failedAt: '2026-12-31T09:00:00Z', reason: 'SRP refused the search', errorKind: 'SRP_ERROR', errorDetail: 'HTTP 500', retryAfter: new Date(Date.now() + 8 * 60_000).toISOString() },
  ];
  const sent = [];
  let reads = 0;
  await page.route('**/api/admin/srp-failed-checks?*', route => route.fulfill({ json: { people: rows } }));
  await page.route('**/api/person-srp-activities*', async route => {
    const r = route.request();
    if (r.method() === 'POST') {
      sent.push(r.postDataJSON());
      rows = rows.filter(x => x.person.id !== r.postDataJSON().individualId); // cluster-notebook drops them once queued
      return route.fulfill({ json: { srpActivities: { status: 'PENDING', requestedAt: new Date().toISOString(), startedAt: null, checkedAt: null, error: null, entries: [], books: [] } } });
    }
    reads++;
    const end = !hold && reads >= 2;
    if (end && again) rows = [{ ...rows[0] ?? {}, person: summary(people[0]), failedAt: new Date().toISOString(), reason: "SRP didn't answer", errorKind: 'TIMEOUT', errorDetail: 'again', retryAfter: new Date(Date.now() + 10 * 60_000).toISOString() }, ...rows];
    return route.fulfill({ json: { srpActivities: { status: end ? (again ? 'FAILED' : 'DONE') : 'RUNNING', requestedAt: new Date().toISOString(), startedAt: null, checkedAt: end ? new Date().toISOString() : null, error: null, entries: [], books: [] } } });
  });

  await page.goto(`${APP_URL}/admin`); await settle(page); await wait(1500);
  const c = card(page, "People we couldn't read from SRP").first();
  ok('the card, with its count, closed', (await c.count()) === 1 && /\(2\)/.test(await c.locator('.card-header').innerText()) && !(await c.innerText()).includes('Try again'));
  const left = card(page, 'Left out of SRP reads');
  if (await left.count()) {
    const order = await page.locator('.card-header').allInnerTexts();
    // Headers are drawn in capitals, so innerText is too.
    const i = order.findIndex(t => /left out of srp reads/i.test(t));
    ok('straight after "Left out of SRP reads"', /couldn.t read from SRP/i.test(order[i + 1] ?? ''), order.slice(i, i + 2).join(' | '));
  } else console.log('    (no "Left out of SRP reads" card locally; order checked in the unit test)');
  await c.locator('.card-header').click(); await wait(800);
  const text = await c.innerText();
  ok('rows: name, reason and date', text.includes(people[0].name) && text.includes("SRP didn't answer · Dec 30, 2026") && text.includes('SRP refused the search · Dec 31, 2026'), text.replace(/\n+/g, ' ⏎ ').slice(0, 240));
  ok('the one held back says when', /Try again in \d+ min/.test(text));
  ok('details closed at first, with the error inside', !(await c.getByText('read timed out after 30 s').isVisible()));
  await c.locator('summary', { hasText: 'Details' }).first().click(); await wait(300);
  ok('details open: the error kind and detail', await c.getByText('read timed out after 30 s').isVisible() && await c.getByText('TIMEOUT').first().isVisible());
  const btn = c.getByRole('button', { name: 'Try again', exact: true });
  ok('Try again, 44px', (await btn.count()) === 1 && ((await btn.boundingBox())?.height ?? 0) >= 44);
  const h0 = await c.locator(':scope .card-body > div > div').first().evaluate(e => Math.round(e.getBoundingClientRect().height)).catch(() => 0);
  await page.screenshot({ path: `${OUT}/failed-checks.png`, fullPage: true });
  await btn.click(); await wait(1200);
  ok('asked for the check once', sent.length === 1 && sent[0].individualId === people[0].id, JSON.stringify(sent));
  ok('waiting: the row stays, though the list was read again without them', (await c.innerText()).includes(people[0].name) && (await c.innerText()).includes('Waiting…'));
  await page.screenshot({ path: `${OUT}/failed-checks-waiting.png`, fullPage: true });
  if (reload) {
    await page.reload(); await settle(page); await wait(2000);
    const c2 = card(page, "People we couldn't read from SRP").first();
    ok('after a reload: the card is still there, though the list no longer has them', (await c2.count()) === 1 && /\(2\)/.test(await c2.locator('.card-header').innerText()));
    await c2.locator('.card-header').click(); await wait(800);
    ok('after a reload: their row says Waiting…', (await c2.innerText()).includes(people[0].name) && (await c2.innerText()).includes('Waiting…'), (await c2.innerText()).replace(/\n+/g, ' ⏎ ').slice(0, 200));
    hold = false;
  }
  await wait(12_000);
  ok('only read while waiting, never asked again', sent.length === 1 && reads >= 2, `posts ${sent.length}, reads ${reads}`);
  const after = await c.innerText();
  if (again) ok('failed again: back with the new date, held back', after.includes(people[0].name) && !after.includes('Waiting…') && /Try again in \d+ min/.test(after), after.replace(/\n+/g, ' ⏎ ').slice(0, 240));
  else ok('read: they leave the list', !after.includes(people[0].name) && /\(1\)/.test(await c.locator('.card-header').innerText()), after.replace(/\n+/g, ' ⏎ ').slice(0, 200));
  console.log('    row height', h0, '| wide:', await page.evaluate(() => document.documentElement.scrollWidth > innerWidth));
  ok('no page errors', errors.length === 0, errors.join(' ; '));
} finally { await browser.close(); }
done();
