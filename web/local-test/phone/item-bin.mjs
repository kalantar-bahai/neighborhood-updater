// #662: the bin under a completed grade (cluster-notebook #801), phone size. Real read, then mocked; changes captured.
import { signedIn, settle, SIZES } from '../browser.mjs';
import { APP_URL } from '../config.mjs';
import { OUT, NUCLEUS } from './common.mjs';
const { browser, page, errors } = await signedIn(SIZES.phone);
const ok = (n, c, x = '') => console.log(`${c ? 'ok  ' : 'FAIL'} ${n}${x ? ` (${x})` : ''}`);
try {
  const rows = (await (await page.request.get(APP_URL + '/api/initial-data')).json()).rows;
  const nid = rows.find(r => r.nucleus === NUCLEUS).id;
  const g = async q => (await (await page.request.get(`${APP_URL}/api/activities?nucleus=${encodeURIComponent(NUCLEUS)}&${q}`)).json());
  const cc = (await g('type=cc')).activities[0];
  const real = (await g(`type=cc&activity=${cc.id}`)).activity;
  const items = real.completedStudyItems;
  ok('real read: canDelete on completed items\' rows', items.length === 0 || items.every(i => [...i.participants.people, ...i.facilitators.people].every(p => 'canDelete' in p)), `${items.length} items`);
  const cur = real.currentStudyItem ?? items[0];
  const people = cur.participants.people.filter(p => p.individualId);
  const teacher = cur.facilitators.people.find(p => p.individualId);
  const nm = p => `${p.firstName} ${p.familyName}`;
  const sent = [];
  let waiting = [];
  let completed = true;
  await page.route('**/api/activities?*activity=*', async route => {
    const j = await (await route.fetch()).json();
    const a = j.activity;
    a.completed = completed; a.endDate = completed ? '2026-05-30' : null; a.pendingChanges = waiting;
    a.changeKinds = ['CORRECT', 'ITEM_DATES', 'ENDED_ADD', 'ADD_PERSON', 'REMOVE_PERSON'];
    a.currentStudyItem = completed ? null : { ...cur, name: 'Grade Now', completed: false, endDate: null };
    a.completedStudyItems = [{ ...cur, name: 'Grade Before', title: null, startDate: '2024-09-07', endDate: '2025-06-01', completed: true,
      facilitators: { ...cur.facilitators, people: cur.facilitators.people.map(p => ({ ...p, canDelete: true })) },
      participants: { ...cur.participants, people: cur.participants.people.map((p, i) => ({ ...p, completed: true, canDelete: i === 0 })) } }];
    await route.fulfill({ json: j });
  });
  await page.route('**/api/activities/changes', async route => {
    sent.push(route.request().postDataJSON());
    await route.fulfill({ json: { change: { id: `m${sent.length}`, status: 'PENDING' } } });
  });
  const open = async () => { await page.goto(`${APP_URL}/?nucleus=${nid}&activities=cc&activity=${cc.id}`); await settle(page); await page.waitForTimeout(1500); };
  const last = () => sent[sent.length - 1];
  for (const state of ['finished', 'open']) {
    completed = state === 'finished'; waiting = [];
    await open();
    const bin = page.getByRole('button', { name: `Delete ${nm(people[0])}` });
    ok(`${state}: child's bin where canDelete, 44px`, await bin.count() === 1 && ((await bin.boundingBox())?.height ?? 0) >= 44);
    ok(`${state}: no bin where canDelete is false`, people.length < 2 || await page.getByRole('button', { name: `Delete ${nm(people[1])}` }).count() === 0);
    ok(`${state}: teacher's bin`, !teacher || await page.getByRole('button', { name: `Delete ${nm(teacher)}` }).count() === 1);
    await bin.click(); await page.waitForTimeout(300);
    const t = await page.locator('body').innerText();
    ok(`${state}: the item's own line`, t.includes(`Delete ${nm(people[0])} from Grade Before? Only if they were added by mistake.`) && !t.includes('untick instead'));
    await page.getByRole('button', { name: /^Delete$/ }).last().click(); await page.waitForTimeout(500);
    ok(`${state}: sends removeFromItem`, last()?.action === 'removeFromItem' && last()?.studyItem === 'Grade Before' && last()?.itemStart === '2024-09-07' && last()?.role === 'PARTICIPANT', JSON.stringify(last()));
    if (state === 'finished') await page.screenshot({ path: `${OUT}/item-bin.png`, fullPage: true });
  }
  // While it waits (queued as CORRECT with no mark): off that grade.
  completed = true;
  waiting = [{ id: 'w1', activityId: cc.id, kind: 'CORRECT', summary: '', status: 'PENDING', code: null, message: null, requestedAt: new Date().toISOString(),
    people: [{ individualId: people[0].individualId, name: nm(people[0]), role: 'PARTICIPANT', completed: null, continues: null, addedBefore: null }],
    endDate: null, item: { name: 'Grade Before', startDate: '2024-09-07' }, next: null, startDate: null, activityType: null, nucleusId: null, items: null }];
  await open();
  ok('waiting: off the grade', await page.getByRole('checkbox', { name: `${nm(people[0])} completed` }).count() === 0);
  console.log('wide:', await page.evaluate(() => document.documentElement.scrollWidth > innerWidth));
  console.log('errors:', errors.filter(e => !/session-token|dev-browser/.test(e)).slice(0, 5));
} finally { await browser.close(); }
