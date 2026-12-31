// #684 list 2 (Q310): Admin → "SRP data to check", phone size. Run as a CSO (as-role.mjs CSO) and as an Administrator.
// The local data has no odd SRP values, so after one real read of the list (the route and cluster-notebook's
// srpDataWarnings agree), the list is mocked with the seed's made-up people; nothing reaches SRP.
//   node local-test/phone/srp-data.mjs
import { signedIn, settle, SIZES, card } from '../browser.mjs';
import { APP_URL } from '../config.mjs';
import { OUT, CLUSTER, NUCLEUS, ok, done } from './common.mjs';

const { browser, page, errors } = await signedIn(SIZES.phone);
const wait = ms => page.waitForTimeout(ms);
try {
  const real = await page.request.get(`${APP_URL}/api/admin/srp-data-warnings?cluster=${encodeURIComponent(CLUSTER)}`);
  const body = await real.json();
  ok('real read: 200 with a list', real.status() === 200 && Array.isArray(body.warnings), `${real.status()} ${JSON.stringify(body).slice(0, 120)}`);

  const people = (await (await page.request.get(`${APP_URL}/api/people?nucleus=${encodeURIComponent(NUCLEUS)}`)).json()).people.slice(0, 2);
  const summary = p => ({ id: p.id, firstName: p.name.split(' ')[0], familyName: p.name.split(' ').slice(1).join(' '), middleNames: null, nickname: null, inSrp: true, place: null, placeSync: null });
  const w = (p, where, message, code) => ({ person: summary(p), code, where, message, firstSeen: '2026-12-30T10:00:00Z', lastSeen: '2026-12-31T09:00:00Z' });
  const warnings = [
    w(people[0], 'Book 1', 'facilitated, not marked completed', 'book_linked_complete_not_completed'),
    w(people[1], null, 'birthdate shown differently', 'birthdate_display_mismatch'),
    w(people[0], 'Grade 2', 'has a date, not marked completed', 'book_dated_not_completed'),
  ];
  await page.route('**/api/admin/srp-data-warnings?*', route => route.fulfill({ json: { warnings } }));
  // And one person in list 1, so both lists show.
  await page.route('**/api/admin/srp-failed-checks?*', route => route.fulfill({ json: { people: [{ person: summary(people[1]), failedAt: '2026-12-30T10:00:00Z', reason: "SRP didn't answer", errorKind: null, errorDetail: null, retryAfter: null }] } }));

  await page.goto(`${APP_URL}/admin`); await settle(page); await wait(1500);
  const c = card(page, 'SRP data to check').first();
  ok('the card, counting people, closed', (await c.count()) === 1 && /\(2\)/.test(await c.locator('.card-header').innerText()) && !(await c.innerText()).includes(people[0].name));
  const order = await page.locator('.card-header').allInnerTexts();
  const i = order.findIndex(t => /couldn.t read from srp/i.test(t));
  ok('straight after "People we couldn\'t read from SRP"', /srp data to check/i.test(order[i + 1] ?? ''), order.slice(i, i + 2).join(' | '));
  await c.locator('.card-header').click(); await wait(800);
  const text = await c.innerText();
  ok('rows: the name, then a line each', text.includes(people[0].name) && text.includes('Book 1: facilitated, not marked completed · Dec 31, 2026')
    && text.includes('Grade 2: has a date, not marked completed · Dec 31, 2026') && text.includes('birthdate shown differently · Dec 31, 2026'), text.replace(/\n+/g, ' ⏎ ').slice(0, 300));
  await page.screenshot({ path: `${OUT}/srp-data.png`, fullPage: true });
  await c.getByRole('button', { name: people[1].name, exact: true }).click(); await wait(1500);
  ok('the name opens the person', await page.getByRole('dialog').count() > 0 || (await page.locator('.pd-panel').count()) > 0);
  ok('not wider than the phone', !(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)));
  ok('no page errors', errors.length === 0, errors.join(' ; '));
} finally { await browser.close(); }
done();
