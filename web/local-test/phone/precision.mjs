// #655: activity dates as precisely as SRP holds them, at phone size. Real read first, then a mocked month/year.
import { signedIn, settle, SIZES } from '../browser.mjs';
import { APP_URL } from '../config.mjs';
import { OUT, NUCLEUS } from './common.mjs';
const { browser, page, errors } = await signedIn(SIZES.phone);
const ok = (n, c, x = '') => console.log(`${c ? 'ok  ' : 'FAIL'} ${n}${x ? ` (${x})` : ''}`);
try {
  const rows = (await (await page.request.get(APP_URL + '/api/initial-data')).json()).rows;
  const nucleus = NUCLEUS;
  const nid = rows.find(r => r.nucleus === nucleus).id;
  for (const code of ['sc', 'cc']) {
    const listRes = await page.request.get(`${APP_URL}/api/activities?nucleus=${encodeURIComponent(nucleus)}&type=${code}`);
    const list = (await listRes.json()).activities ?? [];
    ok(`${code}: list read works`, listRes.ok() && list.length > 0, String(listRes.status()));
    const a = (await (await page.request.get(`${APP_URL}/api/activities?nucleus=${encodeURIComponent(nucleus)}&type=${code}&activity=${list[0].id}`)).json()).activity;
    ok(`${code}: real read has the precision fields`, 'startDatePrecision' in a && 'endDatePrecision' in a && (a.currentStudyItem ?? a.completedStudyItems[0] ?? { startDatePrecision: null }).startDatePrecision !== undefined,
      `${a.startDatePrecision} ${a.endDatePrecision}`);
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await page.route('**/api/activities?*activity=*', async route => {
      const j = await (await route.fetch()).json();
      Object.assign(j.activity, { completed: true, suspended: false, startDate: '2025-09-01', startDatePrecision: 'MONTH', endDate: '2026-01-01', endDatePrecision: 'YEAR', pendingChanges: [] });
      await route.fulfill({ json: j });
    });
    await page.goto(`${APP_URL}/?nucleus=${nid}&activities=${code}&activity=${list[0].id}`); await settle(page); await page.waitForTimeout(1200);
    ok(`${code}: top line "Sep 2025 – ✓ Completed 2026"`, (await page.locator('body').innerText()).includes('Sep 2025 – ✓ Completed 2026'));
    if (code === 'sc') await page.screenshot({ path: `${OUT}/precision.png`, fullPage: true });
  }
  // The list's "since", from the current item's precision.
  await page.unrouteAll({ behavior: 'ignoreErrors' });
  await page.route('**/api/activities?*type=cc&includeChildren*', async route => {
    const j = await (await route.fetch()).json();
    for (const a of j.activities ?? []) if (a.currentStudyItem) Object.assign(a.currentStudyItem, { startDate: '2026-09-01', startDatePrecision: 'MONTH' });
    await route.fulfill({ json: j });
  });
  await page.goto(`${APP_URL}/?nucleus=${nid}&activities=cc`); await settle(page); await page.waitForTimeout(1200);
  ok('cc list: "since Sep 2026"', (await page.locator('body').innerText()).includes('since Sep 2026'));
  console.log('errors:', errors.filter(e => !/session-token|dev-browser/.test(e)).slice(0, 5));
} finally { await browser.close(); }
