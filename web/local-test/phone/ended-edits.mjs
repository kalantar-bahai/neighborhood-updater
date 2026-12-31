// #647, updated 2026-12-31 to the #77/#86 roster (Completed boxes, bins, per-item rows, no Correct screen): editing a finished activity at phone size, as a cluster administrator. The page reads the real activity, made
// finished by a mock (local data has none), with the new kinds in changeKinds; changes are captured, not sent. Then one
// real change (an open activity's start date) goes through the route to local cluster-notebook and is drawn while it waits.
import { signedIn, settle, SIZES } from '../browser.mjs';
import { APP_URL } from '../config.mjs';
import { OUT, NUCLEUS, OTHER_NUCLEUS } from './common.mjs';
const { browser, page, errors } = await signedIn(SIZES.phone);
const ok = (n, c, x = '') => console.log(`${c ? 'ok  ' : 'FAIL'} ${n}${x ? ` (${x})` : ''}`);
const KINDS = ['ENDED_ADD', 'ENDED_REMOVE', 'ENDED_CURRENT', 'ACTIVITY_DATES', 'ITEM_DATES', 'ITEM_FACILITATOR', 'CORRECT'];
const tall = async l => ((await l.boundingBox())?.height ?? 0) >= 44;
const real = process.argv[2] !== 'mock-only';
try {
  const rows = (await (await page.request.get(APP_URL + '/api/initial-data')).json()).rows;
  for (const [code, nucleus] of [['sc', NUCLEUS], ['cc', NUCLEUS], ['jyg', OTHER_NUCLEUS]]) {
    const nid = rows.find(r => r.nucleus === nucleus).id;
    const list = (await (await page.request.get(`${APP_URL}/api/activities?nucleus=${encodeURIComponent(nucleus)}&type=${code}`)).json()).activities ?? [];
    if (!list.length) { console.log(`skip ${code}`); continue; }
    const id = list[0].id;
    const full = (await (await page.request.get(`${APP_URL}/api/activities?nucleus=${encodeURIComponent(nucleus)}&type=${code}&activity=${id}`)).json()).activity;
    ok(`${code}: real read has canMarkCurrent and the new kinds`, full.facilitators.people.every(p => 'canMarkCurrent' in p), JSON.stringify(full.changeKinds));
    const facilitator = full.facilitators.people[0];
    const kid = full.participants.people.find(p => p.inSrp !== false && p.individualId);
    const item = full.currentStudyItem ?? full.completedStudyItems[0];
    const sent = [];
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await page.route('**/api/activities?*activity=*', async route => {
      const j = await (await route.fetch()).json();
      const a = j.activity;
      if (a) {
        a.completed = true; a.endDate = '2026-06-01'; a.startDate = a.startDate ?? '2025-09-07';
        a.changeKinds = [...new Set([...a.changeKinds, ...KINDS])];
        a.facilitators.people = a.facilitators.people.map((p, i) => ({ ...p, canMarkCurrent: true, current: i === 0 && code === 'sc' ? false : p.current }));
        if (a.completedStudyItems.length === 0 && item) a.completedStudyItems = [{ ...item, startDate: item.startDate ?? '2025-09-07', endDate: '2026-06-01', completed: true }];
        a.currentStudyItem = null;
        a.pendingChanges = [];
      }
      await route.fulfill({ json: j });
    });
    await page.route('**/api/activities/changes', async route => {
      sent.push(route.request().postDataJSON());
      await route.fulfill({ json: { change: { id: `m${sent.length}`, status: 'PENDING' } } });
    });
    const open = async () => {
      await page.goto(`${APP_URL}/?nucleus=${nid}&activities=${code}&activity=${id}`); await settle(page); await page.waitForTimeout(1200);
    };
    await open();
    const last = () => sent[sent.length - 1];

    // Dates.
    // The activity's first; a class or group also has one per completed item (#86).
    const datesBtn = page.getByRole('button', { name: 'Edit dates' }).first();
    ok(`${code}: Edit dates, 44px`, (await datesBtn.count()) === 1 && await tall(datesBtn));
    await datesBtn.click(); await page.waitForTimeout(500);
    const end = page.getByLabel('End');
    ok(`${code}: Dates screen with Start and End`, (await page.getByLabel('Start').count()) === 1 && (await end.count()) === 1);
    await end.fill('2026-05-31');
    await page.getByRole('button', { name: 'Save' }).click(); await page.waitForTimeout(1200);
    ok(`${code}: sent only the end`, last()?.action === 'dates' && last()?.startDate === null && last()?.endDate === '2026-05-31', JSON.stringify(last()));
    await open();

    // #77 roster: a finished circle's tutor has a "Completed" box (their Current: endedCurrent); a class or group has no
    // facilitator box (rows are per completed item).
    const tutorBox = page.getByRole('checkbox', { name: /completed$/ }).first();
    if (code === 'sc') {
      ok('sc: tutor Completed box, 44px', (await tutorBox.count()) === 1 && await tall(tutorBox.locator('xpath=..')));
      ok('sc: the unticked tutor shows unticked', !(await tutorBox.isChecked()));
      await tutorBox.click(); await page.waitForTimeout(1200);
      ok('sc: sent endedCurrent', last()?.action === 'endedCurrent' && last()?.individualId === facilitator.individualId && last()?.current === true, JSON.stringify(last()));
      await open();
    } else ok(`${code}: no Current box on a finished ${code}`, (await page.getByRole('checkbox', { name: /current$/ }).count()) === 0);

    // The bin, with its one-line confirm: endedRemove on a circle, removeFromItem under a class's or group's item.
    if (kid) {
      if (code !== 'sc') { const h = page.locator('.card-header', { hasText: /Completed \(/ }); if (await h.count()) { await h.first().click(); await page.waitForTimeout(400); } }
      const bin = page.getByRole('button', { name: new RegExp(`^Delete ${kid.firstName}`) }).first();
      if (await bin.count()) {
        const before = sent.length;
        await bin.click(); await page.waitForTimeout(300);
        const asked = /Only if they were added by mistake\./;
        ok(`${code}: confirm line, nothing sent yet`, asked.test(await page.locator('body').innerText()) && sent.length === before);
        const yes = page.getByRole('button', { name: 'Delete', exact: true });
        ok(`${code}: Delete 44px`, await tall(yes));
        if (code === 'cc') await page.screenshot({ path: `${OUT}/ended-confirm.png`, fullPage: true });
        await yes.click(); await page.waitForTimeout(1200);
        const want = code === 'sc' ? 'endedRemove' : 'removeFromItem';
        ok(`${code}: sent ${want}`, last()?.action === want && last()?.individualId === kid.individualId, JSON.stringify(last()));
      } else ok(`${code}: a bin on someone in SRP`, false, `no "Delete ${kid.firstName}"`);
      await open();
    } else console.log(`${code}: no participant in SRP, skipped the bin`);

    // Add a participant.
    // A circle's Participants card has "+ Add"; a finished class or group adds under its completed item (#86: "+ Add child").
    if (code === 'sc') await page.locator('.card', { has: page.locator('.card-header', { hasText: /Participants/ }) }).getByRole('button', { name: '+ Add' }).click();
    else await page.getByRole('button', { name: /^\+ Add (child|junior youth|participant)/ }).first().click();
    await page.waitForTimeout(500);
    await page.getByLabel('Find a person').fill(facilitator.firstName); await page.waitForTimeout(2000);
    const hit = page.getByRole('option').first().or(page.getByRole('button', { name: new RegExp(facilitator.firstName) }).first());
    if (await hit.count()) {
      await hit.first().click(); await page.waitForTimeout(500);
      const text = await page.locator('body').innerText();
      if (code === 'sc') ok('sc: Completed tick, ticked', await page.getByRole('checkbox', { name: 'Completed' }).isChecked(), text.slice(0, 80));
      else ok(`${code}: completed items ticked`, (await page.getByRole('checkbox').count()) >= 1 && await page.getByRole('checkbox').first().isChecked());
      if (code === 'jyg') await page.screenshot({ path: `${OUT}/ended-add.png`, fullPage: true });
      const add = page.getByRole('button', { name: 'Add', exact: true });
      if (await add.count()) {
        await add.click(); await page.waitForTimeout(1200);
        ok(`${code}: sent endedAdd`, last()?.action === 'endedAdd' && last()?.role === 'PARTICIPANT', JSON.stringify(last()));
      } else ok(`${code}: picked person not in SRP, told so`, text.includes('Push them to SRP first.') && !text.includes('Add them to SRP first.'));
    } else console.log(`${code}: search found no one for ${facilitator.firstName}`);
    await open();

    // #77: a finished circle's participant Completed box is their mark on the book (correct); no Correct screen.
    if (code === 'sc') {
      const pBox = kid ? page.getByRole('checkbox', { name: new RegExp(`^${kid.firstName}.* completed$`) }).first() : null;
      if (pBox && await pBox.count()) {
        const was = await pBox.isChecked();
        await pBox.click(); await page.waitForTimeout(1200);
        ok('sc: participant Completed sends correct', last()?.action === 'correct' && last()?.individualId === kid.individualId && last()?.completed === !was, JSON.stringify(last()));
      } else ok('sc: participant Completed box', false);
      ok('sc: no Correct screen', (await page.getByRole('button', { name: 'Correct' }).count()) === 0);
    } else {
      // #86: no Correct screen; the completed item's card has its own Edit dates (itemDates), + Add <facilitator> and
      // the Completed boxes.
      const itemDates = page.getByRole('button', { name: 'Edit dates' }).nth(1);
      ok(`${code}: the item's own Edit dates, + Add ${code === 'cc' ? 'teacher' : 'animator'}, no Correct`, (await itemDates.count()) === 1
        && (await page.getByRole('button', { name: /^\+ Add (teacher|animator)/ }).count()) === 1 && (await page.getByRole('button', { name: 'Correct' }).count()) === 0);
      await itemDates.click(); await page.waitForTimeout(500);
      await page.getByLabel('End').fill('2026-05-30');
      await page.getByRole('button', { name: 'Save' }).click(); await page.waitForTimeout(1200);
      ok(`${code}: sent itemDates`, last()?.action === 'itemDates' && last()?.endDate === '2026-05-30', JSON.stringify(last()));
    }
    console.log(`${code} wide:`, await page.evaluate(() => document.documentElement.scrollWidth > innerWidth));
  }

  // One real change: an open activity's start date, through the route to local cluster-notebook.
  if (real) {
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    const nid = rows.find(r => r.nucleus === NUCLEUS).id;
    const list = (await (await page.request.get(`${APP_URL}/api/activities?nucleus=${encodeURIComponent(NUCLEUS)}&type=cc`)).json()).activities ?? [];
    const a = list.find(x => !x.completed);
    if (a?.changeKinds?.includes('ACTIVITY_DATES')) {
      await page.goto(`${APP_URL}/?nucleus=${nid}&activities=cc&activity=${a.id}`); await settle(page); await page.waitForTimeout(1200);
      await page.getByRole('button', { name: 'Edit dates' }).first().click(); await page.waitForTimeout(400);
      ok('real: open activity shows Start only', (await page.getByLabel('End').count()) === 0);
      await page.getByLabel('Start').fill('2025-09-01');
      const resp = page.waitForResponse(r => r.url().includes('/api/activities/changes'));
      await page.getByRole('button', { name: 'Save' }).click();
      const r = await resp; const j = await r.json();
      ok('real: cluster-notebook took it', r.status() === 200, JSON.stringify(j).slice(0, 200));
      await page.waitForTimeout(1500); await settle(page);
      const shown = (await page.locator('body').innerText()).split('\n').filter(l => /Sep 1, 2025|2025-09-01|wait/i.test(l));
      ok('real: drawn while it waits', shown.some(l => l.includes('Sep 1, 2025')), JSON.stringify(shown.slice(0, 5)));
    } else console.log('real: no open cc with ACTIVITY_DATES', JSON.stringify(a?.changeKinds));
  }
  console.log('errors:', errors.length ? errors : 'none');
} finally { await browser.close(); }
