// Runs the app on this machine with made-up data and a test sign-in. See web/README.md.
//   npm run local-test                    database, fake SRP, API and app
//   npm run local-test -- --backend-only  database, fake SRP and API, with no Clerk keys
import { spawn, execFileSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { join } from 'node:path';
import {
  API_PORT, API_URL, APP_PORT, APP_URL, DATABASE_NAME, TEST_EMAIL, TEST_PERSON,
  appEnv, backendEnv, clerkKeys, parseKeyFile,
} from './config.mjs';
import { BACKEND_DIR, BACKEND_SIBLING, KEY_FILE, WEB_DIR } from './paths.mjs';

const backendOnly = process.argv.includes('--backend-only');
const children = [];

function stop(code) {
  for (const child of children) child.kill('SIGTERM');
  process.exit(code);
}
process.on('SIGINT', () => stop(0));
process.on('SIGTERM', () => stop(0));

function portFree(port) {
  return new Promise(done => {
    const server = createServer();
    server.once('error', () => done(false));
    server.listen(port, () => server.close(() => done(true)));
  });
}

function run(command, args, options) {
  execFileSync(command, args, { stdio: 'inherit', ...options });
}

function start(name, command, args, options) {
  const child = spawn(command, args, { stdio: 'inherit', ...options });
  child.on('exit', code => { console.error(`${name} stopped (${code}).`); stop(1); });
  children.push(child);
}

// Finds the made-up test user in the TEST Clerk instance, creating it the first time.
async function testUserId(secretKey) {
  const clerk = async (path, init) => {
    const res = await fetch(`https://api.clerk.com/v1${path}`, {
      ...init, headers: { Authorization: `Bearer ${secretKey}`, 'Content-Type': 'application/json' },
    });
    if (!res.ok) throw new Error(`Clerk answered ${res.status} for ${path.split('?')[0]}.`);
    return res.json();
  };
  const found = await clerk(`/users?email_address=${encodeURIComponent(TEST_EMAIL)}`);
  if (found.length > 0) return found[0].id;
  const made = await clerk('/users', {
    method: 'POST', body: JSON.stringify({ email_address: [TEST_EMAIL], skip_password_requirement: true }),
  });
  return made.id;
}

async function main() {
  // Next reads .env.local whatever we set, so it must not be there.
  if (!backendOnly && existsSync(join(WEB_DIR, '.env.local'))) {
    throw new Error('web/.env.local is present. Run this from a git worktree that has no .env.local.');
  }
  let keys = null;
  if (!backendOnly) {
    if (!existsSync(KEY_FILE)) throw new Error(`No test keys: ${KEY_FILE} (see web/README.md).`);
    keys = clerkKeys(parseKeyFile(readFileSync(KEY_FILE, 'utf8')));
  }
  for (const port of backendOnly ? [API_PORT] : [API_PORT, APP_PORT]) {
    if (!await portFree(port)) throw new Error(`Port ${port} is in use. Stop what is using it first.`);
  }

  if (!existsSync(BACKEND_DIR)) {
    const url = execFileSync('git', ['-C', BACKEND_SIBLING, 'remote', 'get-url', 'origin'], { encoding: 'utf8' }).trim();
    run('git', ['clone', '--quiet', url, BACKEND_DIR]);
  }
  run('git', ['-C', BACKEND_DIR, 'fetch', '--quiet', 'origin']);
  // CN_BRANCH runs a cluster-notebook branch that isn't merged yet (a feature that needs it); otherwise main.
  const branch = process.env.CN_BRANCH;
  if (branch) {
    run('git', ['-C', BACKEND_DIR, 'checkout', '--quiet', '--detach', `origin/${branch}`]);
  } else {
    run('git', ['-C', BACKEND_DIR, 'checkout', '--quiet', 'main']);
    run('git', ['-C', BACKEND_DIR, 'merge', '--quiet', '--ff-only', 'origin/main']);
  }

  const env = backendEnv(process.env, keys?.issuer ?? 'https://no-sign-in.invalid');
  const inBackend = { cwd: BACKEND_DIR, env };
  const python = join(BACKEND_DIR, '.venv', 'bin', 'python');
  const admin = (...args) => run(python, ['-m', 'cluster_notebook.admin', ...args], inBackend);
  // The worker only ever runs against the fake SRP.
  // FAKE_SRP_ALL_KINDS=1 sends every kind of person edit to the fake (cluster-notebook #145), so conflicts,
  // held and refused edits can be seen; it is refused without --fake-srp.
  const serveFake = ['-m', 'cluster_notebook.worker', '--serve', '--fake-srp', ...(process.env.FAKE_SRP_ALL_KINDS ? ['--fake-srp-all-kinds'] : [])];

  // --frozen: install from their lock file as it is, never rewrite it (a rewrite blocks the next branch switch).
  run('uv', ['sync', '--quiet', '--frozen'], inBackend);
  // Rebuilt every time, so each run starts from the same made-up data.
  run('dropdb', ['--if-exists', DATABASE_NAME], { env });
  // The fake SRP's own records start fresh too (the worker writes them back as it sends).
  rmSync(join(BACKEND_DIR, 'tmp', `fake_srp_${DATABASE_NAME}.json`), { force: true });
  run('createdb', [DATABASE_NAME], { env });
  run(join(BACKEND_DIR, '.venv', 'bin', 'alembic'), ['upgrade', 'head'], inBackend);
  // The made-up places, people and roles (cluster-notebook's seed; Ada is an Administrator).
  admin('seed-local-places');
  if (keys) admin('link-account', '--name', TEST_PERSON, '--provider-user-id', await testUserId(keys.secretKey));

  start('API', join(BACKEND_DIR, '.venv', 'bin', 'uvicorn'), ['cluster_notebook.app:app', '--port', String(API_PORT)], inBackend);
  start('Fake SRP worker', python, serveFake, inBackend);
  if (keys) {
    start('App', join(WEB_DIR, 'node_modules', '.bin', 'next'), ['dev', '--hostname', 'localhost', '--port', String(APP_PORT)], { cwd: WEB_DIR, env: appEnv(process.env, keys) });
    console.log(`\nApp: ${APP_URL}  Sign in as ${TEST_EMAIL} with the code 424242.\n`);
  } else {
    console.log(`\nAPI: ${API_URL}\n`);
  }
}

main().catch(error => { console.error(error.message); stop(1); });
