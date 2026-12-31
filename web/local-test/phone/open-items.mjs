// #660: an open class's earlier grades as sections (no Completed card, no Correct), phone size. Mocked read; changes captured.
import { signedIn, settle, SIZES } from '../browser.mjs';
import { APP_URL } from '../config.mjs';
import { OUT, NUCLEUS } from './common.mjs';
const { browser, page, errors } = await signedIn(SIZES.phone);
const ok = (n, c, x = '') => console.log(`${c ? 'ok  ' : 'FAIL'} ${n}${x ? ` (${x})` : ''}`);
const tall = async l => ((await l.locator('xpath=ancestor::label[1]').boundingBox().catch(() => null))?.height ?? (await l.boundingBox())?.height ?? 0) >= 44;
try {
  const rows = (await (await page.request.get(APP_URL + '/api/initial-data')).json()).rows;
  const nid = rows.find(r => r.nucleus === NUCLEUS).id;
  const g = async q => (await (await page.request.get(`${APP_URL}/api/activities?nucleus=${encodeURIComponent(NUCLEUS)}&${q}`)).json());
  const cc = (await g('type=cc')).activities[0];
  const sent = [];
  await page.route('**/api/activities?*activity=*', async route => {
    const j = await (await route.fetch()).json();
    const a = j.activity, cur = a.currentStudyItem ?? a.completedStudyItems[0];
    a.completed = false; a.endDate = null; a.pendingChanges = [];
    a.changeKinds = ['ADD_PERSON', 'REMOVE_PERSON', 'COMPLETE', 'SUSPEND', 'CORRECT', 'ITEM_DATES'];
    a.currentStudyItem = { ...cur, name: 'Grade Now', completed: false, endDate: null };
    a.completedStudyItems = [{ ...cur, name: 'Grade Before', title: null, startDate: '2024-09-07', endDate: '2025-06-01', completed: true,
      participants: { ...cur.participants, people: cur.participants.people.map((p, i) => ({ ...p, completed: i !== 1 })) } }];
    await route.fulfill({ json: j });
  });
  await page.route('**/api/activities/changes', async route => {
    sent.push(route.request().postDataJSON());
    await route.fulfill({ json: { change: { id: `m${sent.length}`, status: 'PENDING' } } });
  });
  await page.goto(`${APP_URL}/?nucleus=${nid}&activities=cc&activity=${cc.id}`); await settle(page); await page.waitForTimeout(1500);
  const t = (await page.locator('body').innerText()).toLowerCase();
  ok('earlier grade is a section after the actions', t.includes('grade before') && t.indexOf('complete grade now') < t.indexOf('grade before'), String(t.indexOf('grade before')));
  ok('no Completed card, no Correct', !/completed \(1\)|\bcorrect\b/.test(t));
  const boxes = page.getByRole('checkbox', { name: / completed$/ });
  ok('Completed boxes under it, 44px', await boxes.count() > 0 && await tall(boxes.first()), String(await boxes.count()));
  ok('Current boxes on the current rows', await page.getByRole('checkbox', { name: / current$/ }).count() > 0);
  const second = boxes.nth(1);
  await second.click(); await page.waitForTimeout(400);
  const last = sent[sent.length - 1];
  ok('tick = correct on Grade Before', last?.action === 'correct' && last?.studyItem === 'Grade Before' && last?.completed === true, JSON.stringify(last));
  const edit = page.getByRole('button', { name: 'Edit dates' });
  ok('the grade has Edit dates, 44px', await edit.count() >= 1 && ((await edit.last().boundingBox())?.height ?? 0) >= 44, String(await edit.count()));
  await page.screenshot({ path: `${OUT}/open-items.png`, fullPage: true });
  console.log('wide:', await page.evaluate(() => document.documentElement.scrollWidth > innerWidth));
  console.log('errors:', errors.filter(e => !/session-token|dev-browser/.test(e)).slice(0, 5));
} finally { await browser.close(); }
