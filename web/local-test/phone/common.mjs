// What the phone-size checks share. They run only against `npm run local-test`: the throwaway database (config.mjs's
// DATABASE_NAME), rebuilt from cluster-notebook's made-up seed on every start. So the names below are the seed's
// made-up ones, never real people or places; anything a script makes for itself carries a made-up name too.
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { WEB_DIR } from '../paths.mjs';
export { TEST_PERSON } from '../config.mjs';

// Screenshots go here (gitignored with the rest of local-test/screenshots).
export const OUT = join(WEB_DIR, 'local-test', 'screenshots', 'phone');
mkdirSync(OUT, { recursive: true });

// From the seed.
export const CLUSTER = 'XX-100 Example Cluster';
export const NUCLEUS = 'Maple Court';
export const OTHER_NUCLEUS = 'Cedar Walk';

// "ok  <check>" or "FAIL <check> (detail)"; done() prints the tally and sets the exit code.
let failed = 0;
export function ok(name, pass, detail = '') {
  console.log(`${pass ? 'ok  ' : 'FAIL'} ${name}${detail ? ` (${detail})` : ''}`);
  if (!pass) failed++;
}
export function done() {
  console.log(failed ? `${failed} FAIL` : 'all ok');
  process.exitCode = failed ? 1 : 0;
}

// The People card with everyone listed. Its first filter starts on Resident or Member depending on where the test person
// lives now, which an earlier script may have changed (add-top moves people), so a script never relies on it.
export async function peopleCard(page, card) {
  const people = card(page, 'People').first();
  const first = people.getByLabel('Filter people');
  if (await first.count()) { await first.selectOption({ label: 'All' }); await page.waitForTimeout(400); }
  return people;
}
