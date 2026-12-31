// Makes the test user (config.mjs's TEST_PERSON) hold one role instead of Administrator, or back, in the throwaway
// database only, with cluster-notebook's admin command:
//   node local-test/phone/as-role.mjs CSO        (or ATC, …: only that role at the seed's cluster, no longer an Administrator)
//   node local-test/phone/as-role.mjs admin      (Administrator again, that role ended)
// A role run proves nothing unless the user really isn't an Administrator, so this checks list-roles afterwards.
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { BACKEND_DIR } from '../paths.mjs';
import { backendEnv, TEST_PERSON } from '../config.mjs';
import { CLUSTER } from './common.mjs';

const role = process.argv[2];
if (!role) { console.error('Usage: as-role.mjs <role>|admin'); process.exit(2); }
// backendEnv points DATABASE_URL at the throwaway database, whatever the shell has.
const env = backendEnv(process.env, 'https://no-sign-in.invalid');
const admin = (...args) => execFileSync(join(BACKEND_DIR, '.venv', 'bin', 'python'), ['-m', 'cluster_notebook.admin', ...args], { cwd: BACKEND_DIR, env, encoding: 'utf8' }).trim();
const id = admin('find-person', ...TEST_PERSON.split(' ')).split('\n').map(l => l.trim()).find(l => l.includes(TEST_PERSON))?.split(/\s+/)[0];
if (!id) { console.error(`${TEST_PERSON} not found. Is the local stack running?`); process.exit(1); }
const held = admin('list-roles', '--name', TEST_PERSON);
// Plain string compare (no regex built from the argument): "<role>   at <cluster> (cluster)".
const atCluster = r => held.split('\n').some(l => { const [name, ...rest] = l.trim().split(/\s+/); return name === r && rest.join(' ').startsWith(`at ${CLUSTER}`); });
// Only the one role asked for: any other cluster role from an earlier switch is ended first.
for (const r of ['CSO', 'ATC', 'CIC', 'ABM', 'ATC-Collaborator', 'CIC-Collaborator']) if (r !== role && atCluster(r)) console.log(admin('end-role', '--name', TEST_PERSON, '--role', r, '--at', CLUSTER));
if (role === 'admin') {
  console.log(admin('grant-administrator', '--individual-id', id));
} else {
  if (!atCluster(role)) console.log(admin('grant-role', '--name', TEST_PERSON, '--role', role, '--at', CLUSTER));
  console.log(admin('revoke-administrator', '--individual-id', id));
}
console.log(admin('list-roles', '--name', TEST_PERSON));
