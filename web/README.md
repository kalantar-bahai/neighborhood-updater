# web

The Nucleus Assistant app. See the [repository README](../README.md) for the overview and [CONTRIBUTING.md](../CONTRIBUTING.md) for setup and checks.

## Try screens with made-up data

Runs the app with a throwaway database, a fake SRP and a test sign-in. Nothing real is read or written.

Needs: local Postgres running, `uv`, `srp-client` and `cluster-notebook` checked out next to this repository, and a
Clerk application kept only for this (development instance, email sign-in with "Email verification code" on).

Once: put that application's two test keys in `../../tmp/local-test.env` (outside the repository):

```
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_...
CLERK_SECRET_KEY=sk_test_...
```

Then, from a git worktree (the command refuses to run where `.env.local` exists):

```bash
npm run local-test              # app on http://localhost:3100, API on 8124
npx playwright install chromium # once
npm run screens -- before       # in a second terminal; saves to local-test/screenshots/before/
# to check a change altered nothing: restart local-test, run screens -- after, then
diff -r -x '*.png' local-test/screenshots/before local-test/screenshots/after
```

To start again from the made-up data (after a check that saved changes), stop local-test and run it again: each run
rebuilds the data. `npm run home-tree` prints the home page's list, everything opened, as an indented tree. For a
one-off check, write a script in `local-test/scratch/` (git ignores it) that imports the shared steps from
`local-test/browser.mjs`: `signedIn`, `openNucleus`, `openCard`, `homeTree`.

Sign in as `ada+clerk_test@example.com` with the code `424242` (no email is sent). The first run creates that user in
the test application and clones `cluster-notebook` into `../../cluster-notebook-local`. Each run rebuilds the database
`cn_fake` and the fake SRP's records. Screenshots come from Chromium, so iPhone Safari and keyboard behaviour still need a real phone.

Settings for `npm run local-test`, all optional:

- `CN_BRANCH=<branch>` runs a cluster-notebook branch that isn't merged yet (default: its `main`).
- `FAKE_SRP_ALL_KINDS=1` sends every kind of person edit to the fake SRP, so its made-up cases show:
  - a conflict: Cara Example's phones;
  - a held household address: Dev Example's;
  - a refusal: Gil Example's "hosts devotionals".
- `WORKER_POLL_SECONDS=5` makes the fake worker send within seconds instead of every 5 minutes.

The `edit-details-conflict`, `-held` and `-refused` screens need the last two, and are skipped unless `npm run screens` also runs with `FAKE_SRP_ALL_KINDS=1`.

## Local dev with cluster-notebook

All of the app's data (nuclei, locations, activities, people, roles and permissions) comes from `cluster-notebook`, a separate service. Run it alongside this app:

`cluster-notebook` must be checked out as a sibling of this repository (i.e. `neighborhood/` and `cluster-notebook/` share a parent directory). From inside your `cluster-notebook` checkout, run:

```bash
.venv/bin/uvicorn cluster_notebook.app:app --reload
```

It listens on `http://localhost:8000` by default, which is also the app's default `CLUSTER_NOTEBOOK_URL`. If `.env.local` sets `CLUSTER_NOTEBOOK_URL` to a different port, start uvicorn with a matching `--port` (e.g. `--port 8123`). A mismatch shows up as "fetch failed" in the app and `ECONNREFUSED` in the dev-server log. Requires a local Postgres instance per `cluster-notebook`'s own README/`.env`.
