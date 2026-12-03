// Prints the home page's list, everything opened, as an indented tree (npm run home-tree, with local-test running).
// Handy for checking where each nucleus is placed against an expected tree.
import { homeTree, signedIn } from './browser.mjs';

const { browser, page, errors } = await signedIn();
try {
  console.log(await homeTree(page));
} finally {
  await browser.close();
}
if (errors.length > 0) {
  console.error(`Problems seen:\n${errors.join('\n')}`);
  process.exitCode = 1;
}
