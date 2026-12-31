# Phone-size checks

Playwright scripts that drive the app at phone size (390 × 844) against the local stack, one per feature.
They're run by hand on every pull request that changes what someone sees. They aren't in CI, because they need the
local stack.

## Running them

1. Start the local stack from `web/` (see `web/README.md` for the one-time setup). It serves the app on :3100 and
   cluster-notebook on :8124, over a throwaway database rebuilt from made-up data on every start:

   ```sh
   FAKE_SRP_ALL_KINDS=1 npm run local-test
   ```

2. In another shell, from `web/`, run a check:

   ```sh
   node local-test/phone/tick-saves.mjs
   ```

   Each prints `ok` or `FAIL` per check. Screenshots go to `local-test/screenshots/phone/`, which is gitignored.

3. Stop the stack with Ctrl-C.

Some scripts add made-up people as they run (with a tag argument, so reruns don't clash). Restart the stack for a clean start.

## Checks for one role

The test user signs in as the seed's Administrator. To check what a role sees, switch them in the throwaway database,
then switch back:

```sh
node local-test/phone/as-role.mjs CSO     # or ATC: only that role at the seed's cluster, no longer an Administrator
node local-test/phone/invite-step.mjs cso admin
node local-test/phone/as-role.mjs admin   # Administrator again
```

## The scripts

As of 2026-12-31 every check passes except one: the ticks can move a few pixels after the first tick when the People
list is scrolled to its end (#680). `icon-line.mjs` and `invite-step.mjs` report it until that's fixed.

| Script | Checks |
|---|---|
| `add-top.mjs` | People card + Add: the choices and one button at the top; adding or moving is one tap (#664) |
| `tick-saves.mjs` | Someone's ticks save on tap, with no Save or Cancel; tick rows keep their spacing (#666, #668) |
| `icon-line.mjs <tag>` | Ticking or unticking a role never moves the ticks (Q312, #680) |
| `invite-step.mjs <tag> [admin]` | The invite step after a role with access; Admin → Roles' Invitation filter (#673) |
| `can-merge.mjs admin\|cso` | "Merge with…" for Administrators only, asked without a 403 (#679) |
| `roles-line.mjs` | Admin → Roles: each closed row's roles line; ▶ adds the account line (#670) |
| `push-srp.mjs` | People not in SRP says "Push to SRP" (#674) |
| `ended-edits.mjs [mock-only]` | Editing a finished activity: dates, Completed boxes, the bin, adding, a completed item's dates (#647, #77) |
| `item-bin.mjs` | The bin under a completed grade (#662) |
| `open-items.mjs` | An open class's earlier grades as sections (#660) |
| `precision.mjs` | Activity dates as precisely as SRP holds them (#655) |
| `daily-limit.mjs` | A check held by SRP's daily limit says so; Admin shows today's SRP searches (#657) |
| `failed-checks.mjs [failed\|reload]` | Admin → "People we couldn't read from SRP": rows, Details, Try again → Waiting… (kept across a reload) → read (or back, failed) (#684) |
| `srp-data.mjs` | Admin → "SRP data to check", after list 1: one row a person, a line each "where: what's odd · date" (#684 list 2) |
| `book-chips.mjs` | A person's chips with SRP Books and Courses records: record-only texts by short code, completed white, not completed grey and struck, BC green 🎓 once (#688) |

## Adding one

- Name it for what it checks, and start it with a comment giving the issue and what it checks.
- Use only the local stack and its made-up data: the names in `common.mjs`, or people the script makes with made-up
  names. Never a real person, place or id. The repo is public, and the pre-commit check reads these files too.
- Changes a script makes go through the app as a user would, or are mocked with `page.route`. Never against SRP:
  the local worker only ever runs with the fake SRP.
