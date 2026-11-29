// Settings for running the app locally with made-up data (see web/README.md). Everything here exists
// to keep that run away from real data: test sign-in keys only, a throwaway database, a local API.
// No message here may repeat a key's value.

export const DATABASE_NAME = 'cn_fake';
export const API_PORT = 8124;
export const APP_PORT = 3100;
export const API_URL = `http://localhost:${API_PORT}`;
export const APP_URL = `http://localhost:${APP_PORT}`;
// "+clerk_test" addresses get no email and accept the code 424242, in Clerk development instances only.
export const TEST_EMAIL = 'ada+clerk_test@example.com';
// The made-up person from cluster-notebook's seed that the test user signs in as.
export const TEST_PERSON = 'Ada Example';

/** @param {string} text @returns {Record<string, string>} */
export function parseKeyFile(text) {
  /** @type {Record<string, string>} */
  const vars = {};
  for (const line of text.split('\n')) {
    const match = line.trim().match(/^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (match) vars[match[1]] = match[2].replace(/^(["'])(.*)\1$/, '$2');
  }
  return vars;
}

/**
 * @param {Record<string, string | undefined>} vars
 * @returns {{ publishableKey: string, secretKey: string, issuer: string }}
 */
export function clerkKeys(vars) {
  const publishableKey = vars.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY ?? '';
  const secretKey = vars.CLERK_SECRET_KEY ?? '';
  if (!publishableKey.startsWith('pk_test_')) throw new Error('NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY must be a test key (pk_test_...).');
  if (!secretKey.startsWith('sk_test_')) throw new Error('CLERK_SECRET_KEY must be a test key (sk_test_...).');
  const host = Buffer.from(publishableKey.slice('pk_test_'.length), 'base64').toString('utf8').replace(/\$$/, '');
  if (!/^[a-z0-9-]+\.clerk\.accounts\.dev$/.test(host)) throw new Error('The publishable key is not for a Clerk development instance.');
  return { publishableKey, secretKey, issuer: `https://${host}` };
}

// Anything that could point at real data or real sign-in is removed before ours is set.
const NOT_INHERITED = /^(CLERK_|NEXT_PUBLIC_|DATABASE_URL$|CLUSTER_NOTEBOOK|SRP|REQUEST_LOG$|PG)/;

/** @param {Record<string, string | undefined>} env */
function clean(env) {
  return Object.fromEntries(Object.entries(env).filter(([name]) => !NOT_INHERITED.test(name)));
}

/** @param {Record<string, string | undefined>} env @param {string} issuer */
export function backendEnv(env, issuer) {
  return { ...clean(env), DATABASE_URL: `postgresql+psycopg://localhost/${DATABASE_NAME}`, CLERK_ISSUER: issuer, REQUEST_LOG: 'off' };
}

/** @param {Record<string, string | undefined>} env @param {{ publishableKey: string, secretKey: string }} keys */
export function appEnv(env, keys) {
  return {
    ...clean(env),
    NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: keys.publishableKey,
    CLERK_SECRET_KEY: keys.secretKey,
    CLUSTER_NOTEBOOK_URL: API_URL,
    NEXT_PUBLIC_CLERK_SIGN_IN_URL: '/sign-in',
  };
}
