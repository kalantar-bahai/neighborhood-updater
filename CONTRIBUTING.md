# Contributing

This repository is public and the app handles personal contact data. Never commit secrets, IDs of private documents,
or real names, addresses, emails or phone numbers. Use made-up examples (example.com, 555 numbers).

## Setup

```bash
cd web
npm ci
npm run dev        # http://localhost:3000
```

Settings go in `web/.env.local` (not committed; see the README). Run `pre-commit install` once per clone: it adds the
commit and commit-message checks (gitleaks and a personal-data check). Never bypass them with `--no-verify`.

## Changes

1. Every change has an issue, a branch and a pull request into `main`. Never commit to `main`.
2. Before opening the PR, in `web/`: `npm test`, `npx tsc --noEmit` and `npx eslint <changed files>`.
3. Commit prefixes: `feat`, `fix`, `chore`, `docs`, `perf`, `style`, `copy`. Say why in the body.
4. In the PR, link the issue, describe user-visible changes, and list manual test steps and deploy dependencies.
5. Merging deploys to production. Changes that depend on cluster-notebook ship after its side is live.

## Design notes

Specs and plans stay local (`docs/superpowers/`, gitignored). The backend contract is
[docs/cluster-notebook-api-requirements.md](docs/cluster-notebook-api-requirements.md).
