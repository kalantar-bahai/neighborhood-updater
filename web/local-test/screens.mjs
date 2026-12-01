// Signs in to the locally running app (npm run local-test) and records what it shows, at phone and
// laptop width: the home page, every nucleus with all cards open, and (on one nucleus) its popups and
// opened rows. Each view is saved as a picture (to look at) and as its HTML (to compare two runs exactly;
// pictures can differ by a few faint pixels with nothing changed):
//   npm run screens -- before
//   diff -r -x '*.png' local-test/screenshots/before local-test/screenshots/after
// Rebuild the data (restart local-test) before each run; the last step saves a field and reads it back.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { clerk, clerkSetup } from '@clerk/testing/playwright';
import { APP_URL, TEST_EMAIL, clerkKeys, parseKeyFile } from './config.mjs';
import { KEY_FILE, WEB_DIR } from './paths.mjs';

// The made-up nucleus with the most in it, and one of its people, families and gathering spaces.
// The person-edit cases the fake SRP only plays with FAKE_SRP_ALL_KINDS=1 (see web/README.md). Set it here too when
// local-test runs with it; otherwise these are skipped rather than waiting a minute each and failing.
const ALL_KINDS = !!process.env.FAKE_SRP_ALL_KINDS;
const NEEDS_ALL_KINDS = new Set(['edit-details-conflict', 'edit-details-held', 'edit-details-refused']);
const RICH = { name: 'Maple Court', person: 'Ben Example', family: 'Example household', space: 'Neighbourhood gathering' };
const SIZES = { phone: { width: 390, height: 844 }, laptop: { width: 1280, height: 900 } };

const label = (process.argv[2] ?? 'latest').replace(/[^A-Za-z0-9_-]/g, '-');
const out = join(WEB_DIR, 'local-test', 'screenshots', label);
const keys = clerkKeys(parseKeyFile(readFileSync(KEY_FILE, 'utf8')));
const errors = [];

const settle = async page => { await page.waitForLoadState('networkidle'); await page.waitForTimeout(600); };

// The page as text, without what differs from run to run (scripts, new ids, dates and times).
async function htmlOf(page) {
  const html = await page.evaluate(() => {
    const body = document.body.cloneNode(true);
    body.querySelectorAll('script, style, link, nextjs-portal, next-route-announcer').forEach(e => e.remove());
    const values = [...document.querySelectorAll('input, select, textarea')].map(e => `value: ${e.value}`);
    return `${body.innerHTML}\n${values.join('\n')}\n`;
  });
  return html
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g, 'ID')
    .replace(/\d{1,2}\/\d{1,2}\/\d{4}, \d{1,2}:\d{2}:\d{2}\s?[AP]M/g, 'WHEN')
    .replace(/[A-Z][a-z]{2} \d{1,2}, \d{4}, \d{1,2}:\d{2}\s?[AP]M/g, 'WHEN')
    // Admin change log: entries made in the same moment come in any order, so only their shape is compared.
    .replace(/(System|Ada Example) · [^<]*/g, 'LOG ENTRY')
    .replace(/></g, '>\n<');
}

async function record(page, size, name) {
  // From the top, so the fixed header sits in the same place every time.
  await page.evaluate(() => window.scrollTo(0, 0));
  // The save time differs every run; a fixed one keeps two pictures alike.
  const updated = page.getByText(/^Last updated/);
  if (await updated.count() > 0) await updated.first().evaluate(e => { e.textContent = 'Last updated (time hidden)'; });
  const file = join(out, `${size}-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`);
  await page.screenshot({ path: `${file}.png`, fullPage: true, animations: 'disabled', caret: 'hide' });
  writeFileSync(`${file}.html`, await htmlOf(page));
}

async function openAllCards(page) {
  const cards = page.locator('.card');
  for (let i = 0; i < await cards.count(); i++) {
    const card = cards.nth(i);
    if (await card.locator(':scope > .card-body').count() > 0) continue;
    const header = card.locator(':scope > .card-header');
    // At the arrow: some headers hold buttons further along.
    if (await header.count() > 0) await header.click({ position: { x: 14, y: 14 } });
  }
  await settle(page);
}

// A card by its header title (other cards may contain the same words).
const card = (page, title) => page.locator('.card', { has: page.locator('.card-header', { hasText: title }) });

async function openNucleus(page, name) {
  await page.goto(APP_URL);
  await settle(page);
  // Search finds it whether or not its locality is open.
  await page.getByRole('searchbox', { name: 'Search nuclei' }).fill(name);
  await page.getByText(name, { exact: true }).first().click();
  await settle(page);
  await openAllCards(page);
}

const nameList = title => page => page.locator('label span', { hasText: new RegExp(`^${title}$`) }).first().click();
// Each is opened on a freshly loaded page of the RICH nucleus.
const VIEWS = {
  'circles-plain': page => page.getByRole('button', { name: 'Concentric Circles', exact: true }).click(),
  'circles-aligned': page => page.getByRole('button', { name: 'Concentric Circles (Aligned)' }).click(),
  'estimate-popup': page => page.locator('svg text', { hasText: 'In Conversation' }).first().click({ force: true }),
  'contact-list': nameList('Contact'),
  'promoting-list': nameList('Promoting'),
  'helping-list': nameList('Helping Others'),
  'accompanying-list': nameList('Accompanying'),
  'person-open': page => page.getByText(RICH.person).first().click(),
  'family-open': page => page.getByText(RICH.family).first().click(),
  'space-open': page => page.getByText(RICH.space).first().click(),
  'help-bubble': page => page.getByRole('button', { name: 'Field description' }).first().click(),
  'parent-choices': async page => {
    const box = page.getByPlaceholder('Search nuclei…');
    await box.click();
    await box.pressSequentially('a');
  },
  // A parent page (#189): Maple Court opens "including" its child, Maple Annex (the nucleus views show that).
  'scope-only': async page => {
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.getByRole('button', { name: 'This neighbourhood only' }).click();
  },
  'scope-breakdown': page => card(page, 'Concentric Circles').getByRole('button', { name: /each neighbourhood/ }).click(),
  'scope-activities-prompt': page => card(page, 'Educational Activities').locator('table').click(),
  'aligned-tap-residing': async page => {
    await page.getByRole('button', { name: 'Concentric Circles (Aligned)' }).click();
    await page.locator('svg text', { hasText: 'Residing' }).first().click({ force: true });
  },
  'aligned-tap-conversation': async page => {
    await page.getByRole('button', { name: 'Concentric Circles (Aligned)' }).click();
    await page.locator('svg text', { hasText: 'In conversation' }).first().click({ force: true });
  },
  'people-add': page => page.locator('.card', { hasText: 'People' }).getByRole('button', { name: '+ Add', exact: true }).last().click(),
  'people-hidden': page => page.getByRole('combobox', { name: 'Filter people' }).selectOption('hidden'),
  'person-with-courses': page => page.getByText('Ada Example', { exact: true }).last().click(),
  'add-space': page => page.getByRole('button', { name: '+ Add a space' }).click(),
  'record-modal': async page => {
    await page.getByText(RICH.space).first().click();
    await page.getByRole('button', { name: /^\+ (Record a gathering|Add to the count)$/ }).click();
  },
  'edit-space': async page => {
    await page.getByText(RICH.space).first().click();
    await page.getByRole('button', { name: 'Edit space' }).click();
  },
  'list-search': async page => {
    await nameList('Promoting')(page);
    await page.getByPlaceholder('Search or type a new name...').last().pressSequentially('Exa');
    await page.waitForTimeout(1000);
  },
  'access-search': async page => {
    await page.getByPlaceholder('Search or type a new name...').last().pressSequentially('Exa');
    await page.waitForTimeout(1000);
  },
  'people-add-search': async page => {
    await page.locator('.card', { hasText: 'People' }).getByRole('button', { name: '+ Add', exact: true }).last().click();
    await page.keyboard.type('Exa');
    await page.waitForTimeout(1000);
  },
  'add-child': page => page.locator('.card-header', { hasText: 'Child Nuclei' }).getByRole('button', { name: /Add/ }).click(),
  'edit-details': openEditDetails,
  'edit-details-errors': async page => {
    await openEditDetails(page);
    await dialog(page).getByLabel('First name').fill('');
    await dialog(page).getByRole('button', { name: 'Save', exact: true }).click();
  },
  'edit-details-offline': async page => {
    await openEditDetails(page);
    await fillRequired(page);
    await dialog(page).getByLabel('Family name').fill('Examples');
    await page.context().setOffline(true);
    try {
      await dialog(page).getByRole('button', { name: 'Save', exact: true }).click();
      await dialog(page).getByRole('alert').waitFor();
    } finally {
      await page.context().setOffline(false);
    }
  },
  // The made-up cases cluster-notebook's fake SRP keeps (needs FAKE_SRP_ALL_KINDS=1 and WORKER_POLL_SECONDS=5):
  // each saves, then waits for the screen's re-read to show what SRP did. The fake takes each case once per run.
  'edit-details-conflict': async page => {
    await openEditDetails(page, 'Maple Annex', 'Cara Example');
    await dialog(page).getByRole('button', { name: '+ Add phone' }).click();
    await dialog(page).getByLabel(/^Phone \d+$/).last().fill(`919-555-0${page.viewportSize().width}`);
    // The fake conflicts once per run: the second size sees the change go through (the pending mark clears).
    await saveAndWaitFor(page, /SRP has: /, true);
  },
  'edit-details-held': async page => {
    await openEditDetails(page, 'Cedar Walk', 'Dev Example');
    await dialog(page).getByLabel('Address').fill(`${page.viewportSize().width} Example Lane`);
    await saveAndWaitFor(page, /Not in SRP yet: household differs/);
  },
  'edit-details-refused': async page => {
    await openEditDetails(page, 'Birch Row', 'Gil Example');
    await dialog(page).getByLabel('Yes', { exact: true }).check();
    await saveAndWaitFor(page, /SRP won't accept this value/);
  },
  // Last: it saves, so later views would see the change.
  'edit-details-saved': async page => {
    await openEditDetails(page);
    await fillRequired(page);
    await dialog(page).getByRole('button', { name: '+ Add phone' }).click();
    await dialog(page).getByLabel(/^Phone \d+$/).last().fill(`919-555-0${page.viewportSize().width}`); // one per size: the second run must still be a change
    await dialog(page).getByRole('button', { name: 'Save', exact: true }).click();
    await dialog(page).getByRole('button', { name: 'Save', exact: true }).and(page.locator(':disabled')).waitFor();
  },
};

const dialog = page => page.getByRole('dialog');
// What SRP needs for someone in SRP, in case the fake data leaves them empty.
async function fillRequired(page) {
  await dialog(page).getByLabel('Female').check();
  await dialog(page).getByRole('button', { name: 'Estimated birth year' }).click();
  await dialog(page).getByLabel('Estimated birth year').fill('1990');
}

// Saves, then waits (up to a minute: the fake worker sends, and the screen re-reads every 10 s) for a note.
async function saveAndWaitFor(page, note, orSent = false) {
  await dialog(page).getByRole('button', { name: 'Save', exact: true }).click();
  // First the pending mark, so a note left from an earlier run can't count.
  const pending = dialog(page).getByRole('img', { name: 'On its way to SRP' });
  await pending.first().waitFor();
  const noted = dialog(page).getByText(note).waitFor({ timeout: 60_000 });
  await (orSent ? Promise.any([noted, pending.first().waitFor({ state: 'detached', timeout: 60_000 })]) : noted);
}

// The People card's person, then their "Edit details" screen.
async function openEditDetails(page, nucleus = RICH.name, person = RICH.person) {
  if (nucleus !== RICH.name) await openNucleus(page, nucleus);
  await page.getByText(person).first().click();
  await page.getByRole('button', { name: 'Edit details' }).click();
  await page.getByRole('dialog').waitFor();
}

await clerkSetup({ publishableKey: keys.publishableKey, secretKey: keys.secretKey });
mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
try {
  // One sign-in for the whole run: a second one in a new browser context sometimes came back signed out.
  const page = await (await browser.newContext({ viewport: SIZES.phone })).newPage();
  page.setDefaultTimeout(10_000);
  let size = 'phone';
  page.on('pageerror', e => errors.push(`${size}: ${e.message}`));
  page.on('response', r => { if (r.status() >= 400 && r.url().startsWith(APP_URL)) errors.push(`${size}: ${r.status()} ${new URL(r.url()).pathname}`); });
  await page.goto(`${APP_URL}/sign-in`);
  await clerk.signIn({ page, signInParams: { strategy: 'email_code', identifier: TEST_EMAIL } });

  for (const [name, viewport] of Object.entries(SIZES)) {
    size = name;
    await page.setViewportSize(viewport);
    await page.goto(APP_URL);
    await settle(page);
    await record(page, size, 'home');
    // Each click removes one from the set, so take the first until none is left.
    const closed = page.locator('.cluster-arrow:not(.open)');
    while (await closed.count() > 0) await closed.first().click();
    await record(page, size, 'home-open');

    // The admin page with its one cluster and every card open, then the new-nucleus box from home.
    try {
      await page.goto(`${APP_URL}/admin`);
      await settle(page);
      const cluster = page.locator('.cluster-arrow:not(.open)');
      while (await cluster.count() > 0) await cluster.first().click();
      await settle(page);
      await openAllCards(page);
      await record(page, size, 'admin');
      for (const box of await page.getByPlaceholder('Find a person in this cluster…').all()) await box.pressSequentially('Exa');
      await page.waitForTimeout(1000);
      await settle(page);
      await record(page, size, 'admin-search');
      await page.goto(APP_URL);
      await settle(page);
      await page.getByRole('button', { name: '+ Add', exact: true }).first().click();
      await settle(page);
      await record(page, size, 'new-nucleus');
    } catch (e) {
      errors.push(`${size} admin or new nucleus: ${e.message.split('\n')[0]}`);
    }

    // Every nucleus the test user can see, so new made-up data needs no change here.
    const names = await page.evaluate(async () => (await (await fetch('/api/initial-data')).json()).rows.map(r => r.nucleus));
    if (names.length === 0) errors.push(`${size}: no nuclei on the home page`);
    for (const name of names.sort()) {
      await openNucleus(page, name);
      await record(page, size, name);
    }
    for (const [view, open] of Object.entries(VIEWS)) {
      if (NEEDS_ALL_KINDS.has(view) && !ALL_KINDS) continue;
      try {
        // Each view starts from the default "including" (the switch is remembered per device, #189).
        await page.evaluate(() => { try { localStorage.removeItem('nucleusScope'); } catch { /* none */ } });
        await openNucleus(page, RICH.name);
        await open(page);
        await settle(page);
        await record(page, size, view);
      } catch (e) {
        errors.push(`${size} ${view}: ${e.message.split('\n')[0]}`);
      }
    }
  }

  // A parent page's circle follows the switch (#193): its figures and "(x)" counts differ between "Including" and
  // "This neighbourhood only" (Maple Court's named counts include Maple Annex's people), and come back on return.
  {
    await page.evaluate(() => { try { localStorage.removeItem('nucleusScope'); } catch { /* none */ } });
    await openNucleus(page, RICH.name);
    const circle = async () => (await card(page, 'Concentric Circles').locator('svg text').allTextContents()).join(' ');
    const flip = async name => {
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.getByRole('group', { name: 'Show' }).getByRole('button', { name }).click();
      await settle(page);
    };
    const including = await circle();
    await flip('This neighbourhood only');
    const only = await circle();
    await flip(/^Including/);
    const back = await circle();
    if (including === only) errors.push('scope: the circle shows the same figures in both views');
    if (back !== including) errors.push('scope: the circle did not return to the totals');
    console.log(`Scope check: including and only differ: ${including !== only}; back to totals: ${back === including}`);
  }

  // One save, read back after a reload: in "This neighbourhood only", where Maple Court's own figures are edited.
  const total = () => page.locator('div', { has: page.locator(':scope > label', { hasText: /^Total Population$/ }) }).last().locator('input');
  await page.evaluate(() => { try { localStorage.setItem('nucleusScope', 'only'); } catch { /* none */ } });
  await openNucleus(page, RICH.name);
  await total().fill('321');
  await total().press('Enter');
  await settle(page);
  await openNucleus(page, RICH.name);
  const saved = await total().inputValue();
  if (saved !== '321') errors.push(`save: Total Population reads "${saved}" after saving 321`);
} finally {
  await browser.close();
}
console.log(`Saved: ${out}`);
if (errors.length > 0) {
  console.error(`Problems seen:\n${errors.join('\n')}`);
  process.exitCode = 1;
}
