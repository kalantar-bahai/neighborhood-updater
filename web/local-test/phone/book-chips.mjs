// #688 (Q316): SRP's Books and Courses records join a person's chips, phone size. The fake SRP has no junior youth
// records, so the person check's answer is mocked (nothing reaches SRP); the person, their activities and the catalog
// of texts are the local data. Dev Example facilitates a BC group in the seed.
//   node local-test/phone/book-chips.mjs
import { signedIn, settle, SIZES, card } from '../browser.mjs';
import { APP_URL } from '../config.mjs';
import { OUT, NUCLEUS, peopleCard, ok, done } from './common.mjs';

const NAME = 'Dev Example';
const { browser, page, errors } = await signedIn(SIZES.phone);
const wait = ms => page.waitForTimeout(ms);
try {
  const jy = (await (await page.request.get(`${APP_URL}/api/study-items?type=jyg`)).json()).studyItems ?? [];
  ok('the catalog route answers with the junior youth texts', jy.length > 2, `${jy.length} texts`);
  // Two texts with no activity: one completed (a month-only date), one not; BC as SRP keeps it for the group.
  const [done1, notDone] = jy.filter(t => t.name !== 'Breezes of Confirmation');
  const bc = jy.find(t => t.name === 'Breezes of Confirmation');
  const books = [
    { activityType: 'junior_youth_group', studyItem: done1.name, title: null, role: 'participant', completed: true, completedDate: '2020-02-01', completedDatePrecision: 'MONTH', linked: false },
    { activityType: 'junior_youth_group', studyItem: notDone.name, title: null, role: 'participant', completed: false, completedDate: null, completedDatePrecision: null, linked: false },
    { activityType: 'junior_youth_group', studyItem: bc.name, title: null, role: 'facilitator', completed: false, completedDate: null, completedDatePrecision: null, linked: true },
  ];
  const answer = { status: 'DONE', requestedAt: new Date().toISOString(), startedAt: null, checkedAt: new Date().toISOString(), error: null, entries: [], books };
  await page.route('**/api/person-srp-activities*', route => route.fulfill({ json: { srpActivities: answer } }));

  const nid = (await (await page.request.get(APP_URL + '/api/initial-data')).json()).rows.find(r => r.nucleus === NUCLEUS).id;
  await page.goto(`${APP_URL}/?nucleus=${nid}`); await settle(page); await wait(1500);
  await (await peopleCard(page, card)).getByText(NAME, { exact: true }).first().click(); await wait(2500);
  const panel = page.locator('.pd-panel').filter({ hasText: NAME }).first();
  await panel.getByRole('button', { name: /^.?Activities/ }).click(); await wait(2500);
  // The type's row: its label, then the chips beside it in the same block.
  const row = panel.getByText('Junior youth groups', { exact: true }).locator('xpath=..');
  const chips = await row.locator('button[aria-pressed]').allInnerTexts();
  ok('one chip per text: BC, and the two record-only ones by short code', chips.length === 3 && chips.some(c => c.startsWith('BC')) && chips.includes(done1.shortName) && chips.includes(notDone.shortName), chips.join(' | '));
  const chip = code => row.locator('button[aria-pressed]', { hasText: new RegExp(`^${code}`) }).first();
  const look = async code => chip(code).evaluate(e => [getComputedStyle(e).backgroundColor, getComputedStyle(e).textDecorationLine]);
  const [doneBg] = await look(done1.shortName);
  const [notBg, notLine] = await look(notDone.shortName);
  ok('completed record: a plain white chip', doneBg === 'rgb(255, 255, 255)', doneBg);
  ok('not completed: grey, struck through', notBg === 'rgb(237, 242, 247)' && notLine === 'line-through', `${notBg} ${notLine}`);
  ok('BC: green (facilitating now) with 🎓, once', (await chip('BC').innerText()).includes('🎓') && (await look('BC'))[0] === 'rgb(198, 246, 213)');
  await chip(done1.shortName).click(); await wait(400);
  ok('its lines say the record and the month', (await panel.innerText()).includes('SRP record · completed Feb 2020'));
  ok('44px is not asked of chips (rows unchanged)', ((await chip('BC').boundingBox())?.height ?? 0) < 30);
  await page.screenshot({ path: `${OUT}/book-chips.png`, fullPage: true });
  ok('not wider than the phone', !(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)));
  ok('no page errors', errors.length === 0, errors.join(' ; '));
} finally { await browser.close(); }
done();
