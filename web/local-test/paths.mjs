import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

export const WEB_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..');

// The folder holding the main checkout and its siblings, also when this runs from a git worktree.
const gitDir = execFileSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], { cwd: WEB_DIR, encoding: 'utf8' }).trim();
const PROJECTS_DIR = dirname(dirname(gitDir));

export const KEY_FILE = join(PROJECTS_DIR, 'tmp', 'local-test.env');
// A separate clone of cluster-notebook's main, never their working checkout.
export const BACKEND_DIR = join(PROJECTS_DIR, 'cluster-notebook-local');
export const BACKEND_SIBLING = join(PROJECTS_DIR, 'cluster-notebook');
