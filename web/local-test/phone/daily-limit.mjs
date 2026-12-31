// #657: a check held by SRP's daily limit says so and stops polling; Admin shows today's SRP searches. Phone size.
import { signedIn, settle, SIZES, card } from '../browser.mjs';
import { APP_URL } from '../config.mjs';
import { OUT, NUCLEUS, peopleCard } from './common.mjs';
const { browser, page, errors } = await signedIn(SIZES.phone);
const ok = (n, c, x = '') => console.log(`${c ? 'ok  ' : 'FAIL'} ${n}${x ? ` (${x})` : ''}`);
const body = () => page.locator('body').innerText();
try {
  // Admin: the real read first (null or a figure), then a mocked figure.
  const real = await (await page.request.get(APP_URL + '/api/admin/clusters')).json();
  ok('admin clusters carries srpSearches', 'srpSearches' in real, JSON.stringify(real.srpSearches));
  await page.route('**/api/admin/clusters', async route => {
    const j = await (await route.fetch()).json();
    j.srpSearches = { day: '2026-12-30', searches: 212, perDay: 600, left: 388 };
    await route.fulfill({ json: j });
  });
  await page.goto(APP_URL + '/admin'); await settle(page); await page.waitForTimeout(1500);
  ok('Admin: "SRP searches today: 212 of 600"', (await body()).includes('SRP searches today: 212 of 600'));
  await page.screenshot({ path: `${OUT}/daily-admin.png` });
  await page.unrouteAll({ behavior: 'ignoreErrors' });
  await page.route('**/api/admin/clusters', async route => {
    const j = await (await route.fetch()).json(); j.srpSearches = null; await route.fulfill({ json: j });
  });
  await page.goto(APP_URL + '/admin'); await settle(page); await page.waitForTimeout(1500);
  ok('Admin: no line when null', !(await body()).includes('SRP searches today'));
  await page.unrouteAll({ behavior: 'ignoreErrors' });

  // A person's check, held: the real POST answer with waitingFor set; count the reads after.
  const held = { status: 'PENDING', requestedAt: new Date().toISOString(), startedAt: null, checkedAt: null, error: null, errorDetail: null,
    retryAfter: null, waitingFor: 'SRP_DAILY_LIMIT', unreadableRecords: null, entries: [], books: [] };
  let gets = 0;
  await page.route('**/api/person-srp-activities*', async route => {
    if (route.request().method() === 'GET') gets++;
    await route.fulfill({ json: { srpActivities: held } });
  });
  const rows = (await (await page.request.get(APP_URL + '/api/initial-data')).json()).rows;
  const id = rows.find(r => r.nucleus === NUCLEUS).id;
  await page.goto(`${APP_URL}/?nucleus=${id}`); await settle(page); await page.waitForTimeout(2500);
  const ppl = (await (await page.request.get(`${APP_URL}/api/people?nucleus=${encodeURIComponent(NUCLEUS)}`)).json()).people;
  const who = ppl.find(p => p.inSrp && p.participation?.length && !p.hidden);
  await (await peopleCard(page, card)).getByText(who.name, { exact: true }).first().click(); await page.waitForTimeout(1500);
  await page.locator('button.pd-section-label', { hasText: 'Activities' }).first().click(); await page.waitForTimeout(1500);
  ok('history: "Today\'s limit is reached. Continues tomorrow."', (await body()).includes("Today's limit is reached. Continues tomorrow."));
  ok('no "Looking" or Try again', !/Looking for additional records|Try again/.test(await body()));
  await page.screenshot({ path: `${OUT}/daily-held.png`, fullPage: true });
  await page.waitForTimeout(17000);
  ok('no reads while held (15 s poll)', gets === 0, String(gets));
  console.log('errors:', errors.filter(e => !/session-token|dev-browser/.test(e)).slice(0, 5));
} finally { await browser.close(); }
