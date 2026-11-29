// Signs in to the locally running app (npm run local-test) and saves screenshots of the home page
// and each nucleus page, every card open, at phone and laptop width.
//   npm run screens -- before
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { clerk, clerkSetup } from '@clerk/testing/playwright';
import { APP_URL, TEST_EMAIL, clerkKeys, parseKeyFile } from './config.mjs';
import { KEY_FILE, WEB_DIR } from './paths.mjs';

const SIZES = { phone: { width: 390, height: 844 }, laptop: { width: 1280, height: 900 } };

const label = (process.argv[2] ?? 'latest').replace(/[^A-Za-z0-9_-]/g, '-');
const out = join(WEB_DIR, 'local-test', 'screenshots', label);
const keys = clerkKeys(parseKeyFile(readFileSync(KEY_FILE, 'utf8')));

const settle = async page => { await page.waitForLoadState('networkidle'); await page.waitForTimeout(500); };

async function openAllCards(page) {
  const cards = page.locator('.card');
  for (let i = 0; i < await cards.count(); i++) {
    const card = cards.nth(i);
    if (await card.locator(':scope > .card-body').count() === 0) {
      const header = card.locator(':scope > .card-header');
      if (await header.count() > 0) await header.click();
    }
  }
  await settle(page);
}

await clerkSetup({ publishableKey: keys.publishableKey, secretKey: keys.secretKey });
mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
const errors = [];
try {
  for (const [size, viewport] of Object.entries(SIZES)) {
    const page = await (await browser.newContext({ viewport })).newPage();
    page.on('pageerror', e => errors.push(`${size}: ${e.message}`));
    page.on('response', r => { if (r.status() >= 400 && r.url().startsWith(APP_URL)) errors.push(`${size}: ${r.status()} ${new URL(r.url()).pathname}`); });
    const shot = name => page.screenshot({ path: join(out, `${size}-${name}.png`), fullPage: true });

    await page.goto(`${APP_URL}/sign-in`);
    await clerk.signIn({ page, signInParams: { strategy: 'email_code', identifier: TEST_EMAIL } });
    await page.goto(APP_URL);
    await settle(page);
    await shot('home');
    // Every nucleus the test user can see, so new made-up data needs no change here.
    const names = await page.evaluate(async () => (await (await fetch('/api/initial-data')).json()).rows.map(r => r.nucleus));
    if (names.length === 0) errors.push(`${size}: no nuclei on the home page`);
    for (const name of names) {
      await page.goto(APP_URL);
      await settle(page);
      await page.getByText(name, { exact: true }).first().click();
      await settle(page);
      await openAllCards(page);
      await shot(name.toLowerCase().replace(/ /g, '-'));
    }
  }
} finally {
  await browser.close();
}
console.log(`Screenshots: ${out}`);
if (errors.length > 0) {
  console.error(`Problems seen:\n${errors.join('\n')}`);
  process.exitCode = 1;
}
