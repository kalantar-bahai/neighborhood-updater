// Shared steps for driving the locally running app (npm run local-test) from a Playwright script: sign in once,
// open a nucleus or a card, and read the home page's list as an indented tree. Used by screens.mjs and home-tree.mjs;
// a one-off check can import them too (put it in local-test/scratch/, which git ignores).
import { readFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { clerk, clerkSetup } from '@clerk/testing/playwright';
import { APP_URL, TEST_EMAIL, clerkKeys, parseKeyFile } from './config.mjs';
import { KEY_FILE } from './paths.mjs';

export const SIZES = { phone: { width: 390, height: 844 }, laptop: { width: 1280, height: 900 } };

/**
 * A browser signed in as the test user, at phone width unless told otherwise. `errors` collects page errors and
 * failed app requests. Close `browser` when done.
 */
export async function signedIn(viewport = SIZES.phone) {
  const keys = clerkKeys(parseKeyFile(readFileSync(KEY_FILE, 'utf8')));
  await clerkSetup({ publishableKey: keys.publishableKey, secretKey: keys.secretKey });
  const browser = await chromium.launch();
  // One sign-in for the whole run: a second one in a new browser context sometimes came back signed out.
  const page = await (await browser.newContext({ viewport })).newPage();
  page.setDefaultTimeout(10_000);
  /** @type {string[]} */
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('response', r => { if (r.status() >= 400 && r.url().startsWith(APP_URL)) errors.push([r.status(), new URL(r.url()).pathname, r.headers()['x-clerk-auth-reason']].filter(Boolean).join(' ')); });
  await page.goto(`${APP_URL}/sign-in`);
  await clerk.signIn({ page, signInParams: { strategy: 'email_code', identifier: TEST_EMAIL } });
  return { browser, page, errors };
}

export const settle = async page => { await page.waitForLoadState('networkidle'); await page.waitForTimeout(600); };

// A card by its header title (other cards may contain the same words).
export const card = (page, title) => page.locator('.card', { has: page.locator('.card-header', { hasText: title }) });

export async function openAllCards(page) {
  const cards = page.locator('.card');
  for (let i = 0; i < await cards.count(); i++) {
    const one = cards.nth(i);
    if (await one.locator(':scope > .card-body').count() > 0) continue;
    const header = one.locator(':scope > .card-header');
    // At the arrow: some headers hold buttons further along.
    if (await header.count() > 0) await header.click({ position: { x: 14, y: 14 } });
  }
  await settle(page);
}

// Opens one card by its title, if it is closed.
export async function openCard(page, title) {
  const one = card(page, title).first();
  if (await one.locator(':scope > .card-body').count() === 0) await one.locator(':scope > .card-header').click({ position: { x: 14, y: 14 } });
  await settle(page);
}

// A nucleus's page, found with the home page's search (whether or not its locality is open), every card open.
export async function openNucleus(page, name, { allCards = true } = {}) {
  await page.goto(APP_URL);
  await settle(page);
  await page.getByRole('searchbox', { name: 'Search nuclei' }).fill(name);
  await page.getByText(name, { exact: true }).first().click();
  await settle(page);
  if (allCards) await openAllCards(page);
}

/**
 * Indented text for a list of { depth, text }, two spaces a level.
 * @param {{ depth: number, text: string }[]} entries
 */
export function formatTree(entries) {
  return entries.map(({ depth, text }) => `${'  '.repeat(depth)}${text}`).join('\n');
}

// The home page's list with every heading and parent opened, as indented text: clusters and localities, parents, and
// the nuclei under them, in the order shown. Buttons and badges are left out.
export async function homeTree(page) {
  await page.goto(APP_URL);
  await settle(page);
  // Each click removes one from the set, so take the first until none is left (openings can reveal more).
  for (const closed of ['.cluster-arrow:not(.open)', '.parent-arrow:not(.open)']) {
    const left = page.locator(closed);
    while (await left.count() > 0) { await left.first().click(); await page.waitForTimeout(100); }
  }
  await settle(page);
  const entries = await page.locator('.picker-container').locator('.cluster-name, .parent-name, .picker-item .name').evaluateAll(els =>
    els.map(e => {
      const copy = e.cloneNode(true);
      copy.querySelectorAll('button, [role="button"]').forEach(b => b.remove());
      let depth = 0;
      for (let up = e.parentElement; up; up = up.parentElement) if (up.matches('.cluster-rows, .pocket-rows')) depth++;
      return { depth, text: copy.textContent.trim() };
    }));
  return formatTree(entries);
}
