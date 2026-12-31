# nucleus-assistant → cluster-notebook: target read/write requirements

Written from nucleus-assistant's side, for the cluster-notebook session, for the incremental migration to cluster-notebook. This documents nucleus-assistant's **full target surface** — everything the app will eventually need from cluster-notebook — so the schema can be designed toward the whole shape. We are implementing against it incrementally; today only the devotional-gathering slice (already built) is wired up.

Source of truth for current field shapes: `web/src/types.ts` (`NucleusRow`, `NucleusSummary`, `NucleusDetail`, `InitialData`), `web/src/lib/config.ts` (`COL`), `web/src/lib/data.ts`.

This is additive to what your own `docs/data-model.md` ("Nucleus Assistant" section) and `docs/requirements.md` already captured — that analysis is more thorough on the *why*; this doc is the concrete *what*, shaped as operations.

## 1. Nucleus summary list (Picker page)

**Read**: all nuclei the caller can see, with enough per-nucleus data to compute activity totals and group by type. Today: `NucleusSummary` — nucleus, parentNucleus, grouping, cluster, locality, nucleusType, stage, totalAct, totalPart, totalFof (summed across CC/JYG/SC/Devotionals). Needs pagination/filtering eventually (your own doc already flags `nuclei` as unfiltered/unpaginated) — not urgent at current scale (tens of nuclei), but will matter at the multi-cluster scale your requirements doc targets.

**Write**: none (this is a derived/aggregate view).

## 2. Nucleus detail (read)

**Read**: one nucleus by name, full `NucleusRow` shape:
- Identity: nucleus name, parentNucleus, nucleusType, grouping, cluster, pg, clusterCode (admin-only to edit, see §7)

**parentNucleus — done, 2026-09-14.** You added `parentNucleus: Nucleus` (one-hop lookup, null if unset) and `updateNucleus`'s `parentNucleusName: String` patch field (same partial-update pattern as everything else; `null` clears it). This is our "pocket" grouping feature — one nucleus nested under another in the picker (unrelated to the grouping/cluster hierarchy) — and was the last field with any Sheet dependency; it's now fully wired on both read (`getRowData`) and write (`saveRowData`/`createRowData`), no Sheet involvement left.

**`parentName` (their #110), confirmed with cluster-notebook 2026-11-29.** `Nucleus.parentName: String` is null when there is no parent, the parent is archived, or the parent isn't a Nucleus. Whoever can read the child gets the name, with no further rights check. The app reads it in `nuclei`, `nucleus(name)` and the `updateNucleus` result instead of `parentNucleus { name }`. `parentNucleus` is planned (their #11) to become null, without an error, for callers who may not read the parent; the app no longer selects it (see "Moving a person out" below).

**Corrected, 2026-09-13 (the user directly):** the nucleus *name* itself is now treated as canonical from your side, not ours. Our picker (`/api/initial-data`) is now driven by iterating your `nuclei` list (not the Sheet's rows filtered by membership in yours). The name displayed/used as the lookup key everywhere in our app is your `Nucleus.name`, not the Sheet's own copy of it. Consequence: our "Nucleus" field is now read-only for any existing nucleus (same treatment as Locality/Grouping/Cluster/PG) — renaming via our UI only ever wrote to the Sheet, and since you have no rename mutation, that edit would've silently reverted on next load. It stays editable only when creating a brand-new nucleus (which doesn't exist in your system yet). No change needed on your side — this is purely how we consume your existing `name` field, not a new field request.

**Sheet dependency for authorization/existence — eliminated, 2026-09-14.** The Sheet is no longer consulted at all for per-user authorization or to check whether a nucleus "exists": our own `Access` tab's role entries (a wildcard `*`, or the exact nucleus names an entry names) are the complete authorization answer on their own — cross-referencing those names against Sheet rows was redundant for named entries and, for a wildcard admin, silently capped "everything" at "everything with a Sheet row" (a real bug — a nucleus created without one was invisible to a wildcard admin). Existence is now purely your `nuclei`/`nucleus(name)` answer. This was the last non-field-level Sheet dependency in the app; combined with parentNucleus (above) and create no longer seeding a Sheet row (§4), nucleus creation/access has zero Sheet dependency now.
- Standard: locality, stage, contact name + email, auxBoard, makeup
- Population: totalPop, totalHH, indNum, indPct, hhNum, hhPct (currently hand-entered aggregates; per your data model, should become derived rollups once real Individual/Household records exist — until then, needs to accept a manually-entered aggregate). **Done, 2026-09-13**: totalPop/totalHH/indNum/hhNum now wired to your `population`/`households`/`connectedPopulation`/`connectedHouseholds` fields. indPct/hhPct remain purely client-side computed (percentage of total) — no cluster-notebook equivalent, confirmed not needed.
- Activities: four rollups (ccs, jygs, scs, devotionals), each `{act, part, fof}`. **Done, 2026-09-14**: all four now wired to `ActivitySummary` via `childrensClasses`/`juniorYouthGroups`/`studyCircles`/`devotionalGathering` + the shared `updateActivitySummary` mutation (`ActivityType` enum values are singular: `CHILDRENS_CLASS`/`JUNIOR_YOUTH_GROUP`/`STUDY_CIRCLE`/`DEVOTIONAL_GATHERING`). We also consume `ActivitySummary.isOverridden` now — one flag per activity per nucleus (not per-field) — to highlight manually-entered values in the UI, replacing our old per-field diff against a separately-fetched SRP sheet row entirely. That SRP-sheet cross-check (§7) is now unused for these four fields.
- Qualitative fields, each paired with notes: level, supported/notesSupported, presence/notesPresence, involved/notesInvolved, efforts/notesEfforts, gatherings/notesGatherings
- ~~protagonists/accompaniers as free-text counts~~ — **retired, 2026-09-14**. No longer read/written at all; the Overview card ("Promoting"/"Helping"/"Accompanying") now shows the `protagonist`/`accompanier`/`promoter` role lists (§5) directly, no separate hand-typed count or mismatch signal.
- narrative (free text). **Done, 2026-09-13**: wired to your `Nucleus.narrative` field, plain string, no special semantics needed.

**Correction, 2026-09-13** — verified directly against `web/src/components/DetailView.tsx`, since your read of which qualitative fields are live turned out wrong in both directions:
- **Actually live in the UI today:** `stage` (dropdown for admins / read-only text otherwise, in the Identity card; also shown as a colored badge per nucleus in the `Picker.tsx` list — values `Potential/1, Initial/2, Emerging/3, Expanding/4, Advanced/5, Advanced+/6`), `locality` (dropdown for admins / read-only otherwise in the Identity card, fixed client-side option list `LOCALITY_OPTIONS`; also shown as the subtitle under each nucleus in `Picker.tsx`), `makeup` (free-text "Makeup of Population" textarea, Population card), `presence`/`notesPresence` (the "Social Action" toggle — NOT `efforts`, which has no UI at all), `gatherings`/`notesGatherings` ("Regular Gatherings / Festivals" toggle, correctly mapped to your `hasCommunityGatherings`), and `notesPrevalence` (the general "Notes" field under "Workers & Prevalence", paired with protagonists/accompaniers, not with `level`).
- **Actually dead (no UI, no plans to revive) — removed entirely, 2026-09-14:** `level` (our own field of this name — see resolution below), `supported`/`notesSupported`, `involved`/`notesInvolved`, `efforts`/`notesEfforts`. These weren't just unused — `saveRowData` was still round-tripping their stale page-load values back to the spreadsheet on every unrelated save, silently overwriting anyone editing those columns directly in Sheets. Removed from our data model entirely (not requesting anything from you — this was purely internal cleanup); the spreadsheet columns themselves are untouched for anyone still maintaining them by hand.
- **Field-name mapping is nucleus-assistant's job, not yours** — matches your own stated policy of not naming your fields after any one client's, though in this case you ended up renaming to match ours directly (see below).

**Resolved, 2026-09-13**: your schema briefly had both a `level: String` field (added with our `stage`'s real values, `Potential/Nascent/.../Advanced+` — "Nascent" was your own correction-in-progress typo for "Initial") and an unrelated, uncommented `stage: Int` (stale leftover from an early schema sketch, nothing read/wrote it). You've since removed `stage: Int` and renamed `level` → `stage` (kept as `String`, values corrected to `Initial/2` not `Nascent/2`) — one field, directly named to match our `stage`, no mapping needed. `makeup` maps to your `populationMakeup` (confirmed). ~~`locality` is a plain, unconstrained string on your side~~ — see 2026-09-13 breaking-change correction below, this changed. Our own (separate, dead) `level` field stays unmapped/unmodeled on your side — legacy data, not carried forward.

**Breaking change, 2026-09-13**: `locality` was a hand-entered string on your side; the user found it was wrong relative to your own tracked structure (e.g. Foxglove's hand-typed `locality` was "Foxglove", but its real `location` chain resolves to "Locality B"). You corrected it: `locality` on `Nucleus` is now a **read-only derived value** (walked up from `location`'s containment chain to the nearest Locality-type entity, or null if the chain never reaches one), and `NucleusPatch.locality` was **removed entirely** — writing it now fails GraphQL validation. Nothing currently sets `location`/`locationId` from our side either, so there's no write path to influence this value at all right now. On our side: stopped sending `locality` in `updateNucleus` calls (it was being sent on every single save, not just locality edits, so this was a live break until fixed); the "Locality" field in `DetailView.tsx` is now always read-only (was an admin-editable dropdown against a client-side option list, which is now dead code, removed). If a real write path for `location` ever gets designed, revisit.

**Done, 2026-09-13**: `presence`/`notesPresence` (our "Social Action" toggle) and `gatherings`/`notesGatherings` (our "Regular Gatherings / Festivals" toggle) now wired to your `hasSocialAction`/`socialActionDescription` and `hasCommunityGatherings`/`communityGatheringDescription`. Confirmed your booleans are full tri-state (true/false/null), matching our Yes/No/never-touched exactly — no lossy mapping needed. `level`, `supported`/`notesSupported`, `involved`/`notesInvolved`, `efforts`/`notesEfforts` remain dead, no UI, not modeled on your side either.

**Contact — done, 2026-09-13.** `contact`/`email` (the free-text identity strings above) are retired. Contact is now the same `Individual`/`RoleInNE` pattern as §5's worker lists, using a new `contact` role — the only difference is it holds at most one person (picking/creating someone replaces the current occupant rather than appending). Contact Email is a derived display of that `Individual.email`, not a separately stored value — no write path for it exists or is needed. Uses your existing `workers(role)`/`updateNucleusWorkers`/`individuals`/`createIndividual` operations unchanged; `role` being an open string (per our original §5 request) is what let us add `contact` without any schema change on your side.

**auxBoard — done, 2026-09-13.** You added `Cluster.auxiliaryBoardMembers` (String, nullable, read-only, no mutation): plain text, comma-separated `"<Name> (<Portfolio>)"` entries sourced from your SRP data. We map it straight to our `auxBoard` field, same read-only treatment as `groupOfClusters`/`growthMilestone` above it in the Identity card. This is a stand-in — real per-person linkage (an `Individual` + `RoleInNE` per ABM, portfolio parsed out) is explicitly deferred on your side, not something we're asking for now.

## 3. Nucleus detail (write)

**Write**: update any subset of the above fields for one nucleus, by name. Today this is one `saveRowData(name, formData)` call that writes whichever fields are present in `formData` (partial update semantics — omitted fields are left alone). A single broad "patch nucleus" mutation (rather than one mutation per field) would match this pattern most directly, though per-field mutations (as already done for devotionals) also work if patch semantics are preserved per field.

**Field sensitivity — updated, 2026-09-24.** Two tiers now come from your own `PermissionSet`, not a role name on our side: `canWrite` gates the standard fields (locality — already read-only regardless, see above — stage, makeup, activities, and the protagonist/promoter worker lists); `canChangeIdentity` additionally gates the identity fields: `nucleusType`, `stage`, the name, location and `parentNucleus` (all writable). grouping/cluster/pg/clusterCode stay read-only for everyone regardless of any permission. Contact, ABm Assistant, and Accompanying are no longer admin-gated at all — they're your *recognized* roles now, gated by whether the caller's `assignableRoles` includes that specific role name. Enforcement is no longer solely on our side: we still strip disallowed fields client-side as defense-in-depth, but you reject unauthorized mutations independently now too (`extensions.code: "FORBIDDEN"`, which we detect and surface as a real error).

## 4. Nucleus create / delete

**Write**: create a new nucleus (name + all fields from §2, conflict error if name already exists) and delete a nucleus by name. **Write — updated, 2026-09-24.** No longer global-admin-gated. Create checks `createableEntityTypes.includes('nucleus')` via `myPermissions(entityName: <the target Cluster's name>)` — anchored on the Cluster the new nucleus would belong to. Delete checks `canDelete` via `myPermissions(entityName: <that nucleus's name>)` — anchored on the nucleus itself, not its parent Cluster. Both per-entity now, matching your model.

**Create — done, 2026-09-14.** Wired to `createNucleus(name: String!, clusterName: String!): Nucleus` + the new top-level `clusters: [Cluster!]!` query (for our picker). Identity-only at creation, as we settled on together: name + cluster is all `createNucleus` takes, everything else (stage, population, activities, narrative, social action/gatherings, parentNucleus) is set immediately after via the exact same `updateNucleus`/`updateActivitySummary` calls we already use for editing — no separate full-field create payload needed on your side. `createNucleus` returning `null` (unknown cluster) vs. throwing a real GraphQL error (duplicate name, enforced at your DB level) let us map both to distinct client-facing errors (400 vs. 409) cleanly.

**Update, 2026-09-14:** we no longer write a Sheet stub row on create at all — access control dropped the Sheet dependency entirely (§6/§2), so there's nothing left on our side that needs one.

**Delete — done, 2026-09-14.** Wired to `deleteNucleus(name: String!): Boolean!`. `deleteRowData` is now a pure delegate to it — zero Sheet interaction, matching create/save. Your implementation turned out richer than what we'd assumed when we first asked:

- **Soft delete, not hard delete**: the `Nucleus` row persists (`archivedAt` set) rather than being destroyed, so nothing referencing it is ever left dangling — but it disappears from `nuclei`/`nucleus(name)`/`parentNucleus` immediately, which is all our side needs (we treat `nucleus(name) === null` as "doesn't exist" already, see §2).
- `ActivitySummaryOverride` rows are hard-deleted (no longer meaningful once decoupled from the nucleus).
- Real per-activity `Activity` rows (data we didn't know you modeled separately from `ActivitySummary` — the genuine SRP-sourced cc/jyg/sc/devotional records) are never deleted, only **reassigned** — to the nucleus's `parentNucleus` if it has one, else its resolved Locality, else its resolved Cluster (always present). Mirrors SRP's own "activities are owned by the location" behavior when a Focus Neighbourhood is retired.
- Current `RoleInNE` role-holders are ended, using the same same-day-hard-delete-else-backdated-soft-end rule as ordinary worker-list removal (so undoing a same-session mis-add doesn't leave junk, but real historical tenure is preserved).
- Children pointing here via `parentNucleus` are nulled out, not cascade-deleted — exactly as asked.
- Returns `false` for both "never existed" and "already deleted" (idempotent-delete convention) — we surface that boolean up through `deleteRowData` so our API route can 404 on it, matching how `getRowData`'s existence check already works.

We didn't ask for anything further here — this fully covers what we needed. Our own UI already has a type-the-name-to-confirm step before calling this.

**Create in SRP, SRP status, queued delete — confirmed with cluster-notebook 2026-11-16, not yet deployed** (their issue #32, branch `fn-lifecycle`).

- **Create:** `createNucleus(name, clusterName, srpLocalityName: String)`. With `srpLocalityName`, the nucleus is created at that Locality, immediately and editable, and an SRP create is queued in the same transaction. The worker makes the SRP call. On success it creates and links a Setting and moves the nucleus onto it.
  - The server refuses up front if another Setting or nucleus in that locality has the same name ignoring case.
  - SRP can still refuse later, because it may hold FNs cluster-notebook hasn't read.
- **Locality without SRP:** `createNucleus(name, clusterName)` then `updateNucleus(name, {locationName})`.
- **Push an existing nucleus:** `pushNucleusToSrp(name)` works for a local-only nucleus at a Locality, or at a Setting not yet in SRP. This is also the retry after a refusal.
- **Gate:** for both create-in-SRP and push, the same as create: the cluster's `createableEntityTypes` includes `'nucleus'`.
- **Status:** `Nucleus.srpAction` is null when no action is unfinished. Otherwise it holds:
  - `action`: create | rename | delete
  - `status`: pending | in_flight | refused | failed
  - `requestedAt`
  - `error`
  - `individuals` and `activities`: counts on a refused delete
- **`Nucleus.inSrp: Boolean!`:** true when the location is an SRP-linked Setting. **Promised, not yet landed.**
- **While an SRP action is pending:**
  - Field edits are allowed. They are queued, and the create sends current values.
  - Name and location changes are refused with "An SRP change for this nucleus is pending".
  - Delete works locally, and the queued create is then refused.
- **After a refusal:** the nucleus stays local with `srpAction.status = refused` and the reason. The user fixes the cause, usually by renaming, then calls `pushNucleusToSrp` again.
- **Delete of a nucleus in SRP:** it is queued and `deleteNucleus` returns true. `srpAction` then shows the pending delete, or a refusal with the counts of people and activities still assigned in SRP. Those are moved by hand in SRP, the locality is read again, then the delete is retried.
- Rename and delete of a nucleus already in SRP stay "SRP first".

**Follow-ups, confirmed with cluster-notebook 2026-11-16 (fn-lifecycle; some still promised):**
- **Rename:** `updateNucleus(name, {name: "New"})`, gated by `canChangeIdentity`.
  - A nucleus not in SRP is renamed at once.
  - A nucleus in SRP has its rename queued.
  - Rename is refused while any SRP action is pending.
- **Re-queue (promised):** if the latest `srpAction` is `{create, refused}` and the nucleus isn't linked, a rename, or a move to another Locality or an unlinked Setting, queues a fresh create in the same transaction. A clash refuses the whole update with `SRP_NAME_CLASH`. A `failed` create is never re-queued. The owner asked for this so users never press "push" again.
- **`refused` vs `failed`:**
  - `refused`: SRP or cluster-notebook's own checks said no, and a person has to change something.
  - `failed`: an unexpected error persisted through 3 automatic attempts, and it needs a developer.
  - `in_flight`: the worker is running it now; treat it as pending.
- **Error codes (promised):** `NAME_TAKEN`, `SRP_NAME_CLASH`, `SRP_NOT_AT_LOCALITY`, `SRP_ALREADY_LINKED`, `SRP_ACTION_PENDING`, `SRP_IN_USE`, `SRP_NOT_DEFAULT`, `SRP_NOT_NEIGHBORHOOD`.
- **Pending delete:**
  - The nucleus stays visible in `nuclei` and `nucleus(name)` with `srpAction {delete, pending}` until SRP accepts, then it is archived.
  - Field edits are refused while the delete is pending (promised).
  - A refused delete leaves the nucleus fully live.
- **Push of non-Neighborhood nuclei** will be refused (`SRP_NOT_NEIGHBORHOOD`). Network and Population nuclei never get `inSrp` or `srpAction`.
- **No `dismissSrpAction`:** owner decision. A refused action stays until a later SRP action succeeds.

**Final API, confirmed with cluster-notebook 2026-11-16** (fn-lifecycle; not yet pushed or deployed):
- `Nucleus.inSrp: Boolean!` has landed. Every code listed above is live.
- **Extra code `SRP_IS_NEIGHBOURHOOD`:** keep the "OU" spelling. It is returned when someone moves a nucleus that is already in SRP, and its message tells the user to delete it instead. We map it to a 409 using their message.
- **While a delete is pending,** all edits are refused, including `updateActivitySummary`.
- **`deleteNucleus` is refused only while an action is pending or in_flight** (`SRP_ACTION_PENDING`). A refused or failed action blocks nothing, so a nucleus whose create was refused can be deleted locally.
- **`SrpAction.srpChanged: Boolean!`** (confirmed 2026-11-17, live): true when SRP has applied the change, or may have. Meaningful when `status` is `failed`. `refused` means it did not happen in SRP; `failed` with false means it never reached SRP; `failed` with true means SRP may already hold the change (a failed create can exist in SRP though `inSrp` is false; a failed delete can be gone from SRP though `inSrp` is true). We show it as check-SRP.
- **Giving up on SRP:** moving a refused-create nucleus to its Cluster applies the move without re-queueing. `srpAction` stays `{create, refused}`, and whether to show it is our UI call. We show such a nucleus as "Not in SRP" (grey), not refused.

**Home nucleus, confirmed with cluster-notebook 2026-11-18** (cluster-notebook #39 step one; in production at their 6f7bbb6, migration 7d2f4a6c8e10). Supersedes the rename and delete notes above where they differ:
- **`inSrp` means "is the home nucleus of an SRP FN"**, recorded explicitly (set by create-in-SRP, push, and the read path). Other nuclei at the same Setting get false.
- **`srpName: String`**: SRP's last-known name for the FN; null unless `inSrp`. It differs from `name` while a rename waits for SRP, after SRP refused one, or after an FN was renamed in SRP directly (seen at the next read).
- **Rename applies at once** for any nucleus. For a home nucleus it also renames the Setting and queues the SRP rename. Up-front refusals: `NAME_TAKEN`, `SRP_NAME_CLASH`, `SRP_ACTION_PENDING`. Renaming to `srpName` adopts SRP's name and queues nothing.
- **`pushNucleusToSrp`** also re-sends the name for an out-of-step home, and on a non-home nucleus at a linked Setting creates a new FN and Setting and moves the nucleus there as its home. New code `SRP_FN_HAS_NO_HOME`.
- **Delete of a home nucleus** is queued (no `SRP_IN_USE` any more). SRP's live count decides: refused leaves `{delete, refused}` with `individuals`/`activities`; success archives it and moves other nuclei at the Setting to the parent nucleus's home Setting (same locality) or the Locality. Deleting any nucleus moves its child nuclei up to its own parent.
- Only a home nucleus's edits go to SRP. Moving a home nucleus stays refused (`SRP_IS_NEIGHBOURHOOD`).

**Further changes, confirmed with cluster-notebook 2026-11-17** (fn-lifecycle; no field changes, no code change needed here):
- **Names are unique among live nuclei only.** An archived nucleus keeps its name, and a new nucleus or a rename may reuse it. Every lookup by name skips archived entities, so a name held only by an archived nucleus resolves to null.
- **`createNucleus` with `srpLocalityName` is all-or-nothing.** If the SRP request is refused at once (for example `SRP_NAME_CLASH`), the mutation fails and no nucleus is created. The "+ Add" dialog already shows that error and stays open. A late refusal from the worker still gives `{create, refused}`.
- **Edits to SRP-mapped fields are queued whether or not the nucleus is in SRP.** Being in SRP only decides when they are sent; a later push sends the current values. Edits made while local do reach SRP once pushed.
- **`pushNucleusToSrp`:** the nucleus type, when set, must be Neighborhood (`SRP_NOT_NEIGHBORHOOD`).
- **`individuals` / `activities`** can also appear on a failed delete, not only a refused one. We show them only for a refused delete; a failed delete shows the generic or check-SRP message.
- **`srpChanged` on a pending action** means the worker is finishing the local half itself. We show it as pending.
- **A failed action's `error`** always starts with a prefix saying whether SRP already changed. We don't display `error` for failed actions.

## 5. Worker lists (named-list pattern)

**Done, 2026-09-13.** Worker lists are now backed by your `Individual`/`RoleInNE` model end to end, not free-text strings.

**Read**: `nucleus(name).workers(role)` returns ordered `Individual` records (`id`, `firstName`, `familyName`, `middleNames`, `nickname`, `sex`, `phone`, `email`, `ageCategory`). We display `individualDisplayName` — first + middle + family, falling back to `(unnamed)`, with `nickname` appended in parens.

**Write**: `updateNucleusWorkers(nucleusName, role, personIds: [String!]!)` replaces the full ordered list for a (nucleus, type) pair, taking `Individual.id`s rather than name strings — matches our "send the new full ordered list" pattern exactly.

**New**: `individuals(nucleusName, search)` (PII-scoped search by the nucleus's cluster) and `createIndividual(name, nucleusName)` (full-string name only) back a search-or-create UX in the worker-list editor — type to search, click a suggestion to add, or press Enter with no match to create a brand-new `Individual` and add them in one step. No `Individual` update mutation exists yet, so the editor never offers renaming an existing person — only add/remove/reorder.

**`promoter` — done, 2026-09-14.** Added as a fifth role value (alongside `accompanier`/`protagonist`/`abm-assistant`/`contact`), displayed as "Promoters" in a restructured Overview card. No schema change needed on your side — same as `contact`, this only worked because `role` is an open string. Multi-valued (not single, unlike `contact`), read-write access level (not admin-gated).

Wired into nucleus-assistant: `getRowData`/`getNucleusWorkers`, `/api/workers` (read/write personIds), new `/api/individuals` (search/create). 34+ new/updated tests, all passing.

**Cross-check signal**: the `protagonists`/`accompaniers` free-text count fields in §2 are compared against these lists' lengths client-side to flag a "mismatch" (not auto-reconciled). No API implication beyond exposing both.

## 6. Access control — done, 2026-09-24

No longer deferred — this is now our sole authorization source, replacing the Sheet-based `Access` tab entirely (that tab and its code are removed from our side; the underlying Google Sheet itself is untouched, just no longer read).

We read your `PermissionSet` (`canRead`, `canWrite`, `canChangeIdentity`, `canDelete`, `canAssignRoles`, `assignableRoles: [String!]!`, `createableEntityTypes: [String!]!`) via `Nucleus.myPermissions` (batched onto our existing nuclei-list query — no extra round trip), `Query.myPermissions(entityName)` (ad hoc, per-route checks), and `Query.assignableRoleDetails(entityName)` (role name + its real `PermissionSet` together, backing a "manage access" picker with real descriptions instead of bare role names). We no longer call `Query.isAdministrator` (the create entry point is gated by `createableEntityTypes` on the cluster).

Recognized roles (gated by `assignableRoles` membership when assigning): `accompanier`, `contact`, `abm-assistant`, plus whatever else your `assignableRoleDetails` returns (ATC/ATC-Collaborator/CIC/CIC-Collaborator/CSO, per our design consult). Informal roles (`protagonist`, `promoter` — your own open question, #14 on your side): freely assignable to anyone with `canAssignRoles` true, no `assignableRoles` check.

Role assignment (both kinds) goes through the same `updateNucleusWorkers`/`workers(role)` you already exposed for §5's worker lists — no separate mutation needed. Permission denials carry `extensions.code: "FORBIDDEN"` on the GraphQL error, which we detect specifically and surface as a real "you don't have permission" message rather than a generic failure.

## 7. SRP-sourced comparison data — fully retired, 2026-09-14

The Devotionals/Education report aggregates (scraped into our own Sheet by the since-removed `srp-cache` scripts) were used as a read-only cross-check against the hand-entered activity rollups in §2 — retired when all four rollups moved onto your `ActivitySummary.isOverridden` flag directly (§2). The one field that outlived that migration, `facilitators` (a per-nucleus name list, sourced from the Education tab), is also done now: you added `ActivitySummary.facilitators` (Int, count) and `.facilitatorNames` (String) — human-entered only on your side too, no real SRP source for either, but now readable/writable through you instead of our sheet. Our UI only shows one combined line per nucleus, not per activity type, so we dedupe/join the four `facilitatorNames` values client-side. We're not yet writing to `facilitators`/`facilitatorNames` (still read-only in our UI) — flagging that as the natural next micro-slice if useful, otherwise no urgency. With this, our Education sheet tab is no longer read anywhere in the app. **Update, 2026-09-14:** the `srpNames` picker-badge feature (§1) that was the Devotionals tab's last remaining use has been dropped outright (the badge itself is retired, not just its data source) — `srp-cache`'s entire spreadsheet is now unread anywhere in this app.

## Suggested next-slice ordering

Given devotionals (§2/§3, one of four activity rollups) is done, natural next slices in rough order of value/effort:
1. **Done, 2026-09-14** (initially 2026-09-13 for devotionals only). All four activity rollups (cc/jyg/sc/devotionals) — same shape, one shared `updateActivitySummary` mutation and `ActivityType` enum (singular values: `CHILDRENS_CLASS`/`JUNIOR_YOUTH_GROUP`/`STUDY_CIRCLE`/`DEVOTIONAL_GATHERING`). Also consuming `ActivitySummary.isOverridden` now to drive the UI's amber-highlight, replacing our old SRP-sheet cross-check (§7) entirely for these four fields.
2. **Done, 2026-09-13.** `stage`/`locality`/`populationMakeup` are live via `updateNucleus(name, patch: NucleusPatch)` and wired into nucleus-assistant's `getRowData`/`saveRowData` (not `createRowData` — see below). **Contact — done, 2026-09-13**, see §2. **auxBoard — done, 2026-09-13**, see §2 — landed as a plain read-only `Cluster.auxiliaryBoardMembers` string rather than the Individual-role shape originally expected; real per-person linkage remains deferred on your side.
3. **Done, 2026-09-13.** Worker lists (§5) — now backed by `Individual`/`RoleInNE`, search-or-create UX wired up.
4. Identity fields + create/delete (§4) — lowest frequency of use, fine to defer. **Nucleus creation — done, 2026-09-14**, see §4: `createNucleus`/`clusters` are live, `createRowData` no longer does a full-row Sheet seed-write (or any Sheet write) at all. **Partially done, 2026-09-13**: `grouping`/`cluster`/`pg` (`Cluster.groupOfClusters`/`name`/`growthMilestone`) are wired read-only — confirmed with the user: `grouping` = Group of Clusters (the SRP tier above Cluster), `pg` = Program of Growth milestone code (M1/M2/M3, mapped from your three verbatim strings), `clusterCode` needs no field, parsed from `cluster.name` — **done, 2026-09-13**: derived client-side (first whitespace-separated token of `cluster.name`), no longer a stored/editable field on our side either. `contact`/`email` — **done, 2026-09-13**, see §2. `auxBoard` — **done, 2026-09-13**, see §2, via `Cluster.auxiliaryBoardMembers`. `parentNucleus` — **done, 2026-09-14**, see §2. `nucleus` (the name itself) remains read-only everywhere except create — no rename mutation exists, by design (§2). **Delete — done, 2026-09-14**, see §4: soft delete, with Activity-row reassignment and role-holder ending; `deleteRowData` is now Sheet-free.

**`nucleusType` — done, 2026-09-13.** You exposed `nucleusType` (query + patch); it always reads "Neighborhood" when `location` is set. Initially held this back over a miscategorization concern (our picker groups nuclei into Neighborhood/Network/Population cards by this field), but the user corrected the premise: Network/Population nuclei aren't location-bound by definition, so they'd never have a `location` set and would naturally take the settable path, keeping their real stored type. The override only ever fires for nuclei that are already location-bound Neighborhoods — not a data-corruption risk. Wired up on both the detail view and the picker (`/api/initial-data`, matching how locality/stage/devotionals are sourced there).

No response needed by any deadline — this is context for whatever schema-design work you're already doing. Happy to answer follow-up questions about any field's exact current semantics.

## People card, confirmed with cluster-notebook 2026-11-18 (phase 1, main eb96f9d)

```graphql
type PersonSummary { id: String! firstName: String middleNames: String familyName: String nickname: String place: Location }
type Location { name: String! type: PlaceType! locality: String cluster: String }  # locality only for a SETTING; cluster null for a CLUSTER
type NucleusPerson { individual: PersonSummary! roles: [String!]! isResident: Boolean! }
Nucleus.people: [NucleusPerson!]!
Query.individuals(nucleusName: String!, search: String = null, limit: Int = null): [PersonSummary!]!
```

- `people`: current roles held on this nucleus itself (not at its Cluster or Locality), plus, on a home nucleus
  only, everyone placed at its Setting (`isResident`). A parent's list doesn't include its children's people.
  Ordered by family then first name. Readable wherever the nucleus is readable.
- `individuals`: everyone placed in the nucleus's cluster, not only role holders. Needs WRITE on the nucleus (a
  reader gets `[]`). We ask for `limit: 21` and show 20.
- Owner's rulings (new read exposures, recorded in cluster-notebook's authorization rules): readers of a nucleus
  see the names of its people, including residents with no role; editors can search everyone in the cluster.
  Names and place only: `PersonSummary` has no phone, email, sex or age.
- `PersonSummary.id` is the id `updateNucleusWorkers.personIds` takes.
- Breaking change: `individuals` returns `PersonSummary`, not `Individual`. We switched our selection to the name
  fields first (PR #48). `workers(role)` and `createIndividual` still return `Individual`.

## People card moves, confirmed with cluster-notebook 2026-11-19

Phase 2 of the People card. Built on
cluster-notebook branch `move-individuals`; SRP follows through srp-client `set_place`.

- `Location.id: String!` on every Location (`PersonSummary.place`, `Nucleus.location`, ...). Moves always use it,
  never a name: setting names repeat across localities (cluster-notebook #41).
- `moveIndividuals(individualIds: [String!]!, locationId: String!, withHousehold: Boolean = false): [MoveResult!]!`
  - `MoveResult { individual: PersonSummary  moved: Boolean!  code: String }`. Per-person codes `NOT_FOUND`,
    `OTHER_CLUSTER`, `FORBIDDEN`, `ALREADY_THERE`; `individual` is null for the first three (privacy).
  - Whole-call errors (`extensions.code`): `FORBIDDEN`, `LOCATION_NOT_FOUND`, `NOT_A_PLACE` (a Cluster, a Nucleus, or a
    Setting not linked to an SRP FN).
  - We always send `withHousehold: true` (owner, 2026-11-19: srp-client looks up the household contact, so a
    household moves together).
  - Permission: the caller can edit the home nucleus of the old place or the new one; where a side has no home
    nucleus, editing any nucleus in the person's cluster counts.
- `PersonSummary.placeSync: PlaceSync` (null if no change): `{ status code error household householdSize requestedAt }`.
  We read `status` (`pending | in_flight | synced | refused | failed | not_in_srp`) and `code`, never `error` (#43).
  Refusal codes: `FN_NOT_IN_LOCALITY`, `LOCATION_NOT_FOUND`, `NOT_IN_SRP_RECORDS`, `OUT_OF_SCOPE`, `INVALID`; a failed
  write carries SRP's code (e.g. `O026`, record locked).
- `Location.localityId` (the containing Locality's id for a SETTING, else null) and `Location.homeNucleus` (the home
  nucleus name for an FN-linked Setting with a recorded home, else null; shown to anyone who sees the place, owner's
  choice). Both are on every Location, including `Nucleus.location` and `parentNucleus { location }` (branch
  `move-individuals`, b0f035e).
- `withHousehold: true` always works: srp-client finds the household contact and moves the whole household, and
  cluster-notebook moves the other members locally from its result.

## Person in SRP, confirmed with cluster-notebook 2026-11-19

- `PersonSummary.inSrp: Boolean!` (cluster-notebook PR #45), on every PersonSummary (`Nucleus.people[].individual`,
  `individuals(...)`, `placeSync.household`). True if SRP has given us this person; false if they exist only here
  (`createIndividual` never creates anyone in SRP). False doesn't prove SRP lacks them: someone typed in here may
  duplicate a person SRP holds. No pending or unknown state.
- The People card shows it as a dot after each name: green "In SRP", red "Not linked to SRP (only in Nucleus Assistant)".

## People card details, confirmed with cluster-notebook 2026-11-20

Phase A (cluster-notebook PR #46).

- `NucleusPerson.ageCategory: AgeCategory` (`CHILD | JUNIOR_YOUTH | YOUTH | ADULT`; null when SRP hasn't given us the
  person) and `NucleusPerson.devotionalHost: DevotionalHostRole` (`HOST | CO_HOST`; null = not a host, or not known).
  They are on `NucleusPerson`, not `PersonSummary`, so they don't reach the cluster-wide "+ Add" search. The People
  card shows them as row marks (🕯, a grey age tag) and filters.
- `Query.personDetails(individualId: String!, nucleusName: String!): PersonDetails`
  - `PersonDetails { individual: PersonSummary!  estimatedAge: Int  isRegistered: Boolean  registrationDate: Date
    address: String  phones: [String!]!  emails: [String!]!  srpComments: String  checks: PersonChecks }`
  - `PersonChecks { backgroundCheckExpiration: Date  motorVehicleClearance: Boolean }` (true cleared, false not
    cleared, null unknown).
  - Null means not permitted, an unknown nucleus, or the person isn't one of that nucleus's people. No error codes.
    `/api/person-details` turns null into a 404, and the card then shows no Details section and no hint.
  - `individual.inSrp` false means an app-created person: the card shows "Not in SRP; nothing synced".
  - These restricted fields are read only through `/api/person-details`, one call per panel open, never with a list.
- Tiers:
  - Tier 1 (`personDetails` non-null): anyone who can edit the nucleus: its contacts and accompaniers, those of a
    parent nucleus, and the cluster roles ATC, CSO and CIC and their collaborators.
  - Tier 2 (`checks` non-null): an accompanier on the nucleus itself, or one of those cluster roles. A contact alone
    never sees checks.
- Side effect: `Individual.phone` / `email` on `workers(role)` are now null unless the caller is tier 1 on that
  nucleus, so the Identity card's "Contact Email" is blank for other readers.

### Phase B, confirmed with cluster-notebook 2026-11-21 (deployed)

- `NucleusPerson.participates: Boolean!`: a participant on the roster of an activity that is not completed.
- `NucleusPerson.facilitates: Boolean!`: a current facilitator on the roster of an activity that is not completed.
- `NucleusPerson.participation: [Participation!]!`, newest first, visible to anyone who can read the nucleus.
  - `Participation { activityId: String!  activityType: String!  heldAt: String  role: ActivityRole!
    studyItem: String  studyItemTitle: String  startDate: Date  endDate: Date  completed: Boolean!  current: Boolean! }`,
    `enum ActivityRole { PARTICIPANT FACILITATOR }`.
  - `activityType` is `cc`, `jyg` or `sc` (shown as Children's class, Junior youth group, Study circle).
  - SRP activities have no name, so `heldAt` (the name of the activity's nucleus, Setting or Locality) replaced
    the proposed `activityName`.
  - One entry per study item (book, grade or text) the person was on, plus one per activity with no study item at
    all (`studyItem` null, the activity's own dates). `participates` / `facilitates` cover both.
  - Confirmed with cluster-notebook 2026-12-25 (live at their 6dfaf8d; na #606): `startDatePrecision`, `endDatePrecision`
    and `activityStartDatePrecision`, each `DatePrecision` (DAY, MONTH, YEAR), null when the date is null or not read again
    yet (shown as it is). The person check's `items` and `books` carry `completedDatePrecision` (no start precision).
    Values fill in at each locality's next nightly read, older circles' book dates at the Sunday full read, and the
    check's at each person's next check.
  - Confirmed with cluster-notebook 2026-12-26 (their #699/#700; na #619): Participation's `joinedOn`, `joinedHow`, `leftOn`,
    `leftHow`, the person's own dates from their latest period on the activity in that role (the same on each study-item
    row), null when not recorded (every entry before 2026-12-26). `*How` is APP (exact) or SRP_READ (approximate). The
    app narrows each row with them (later start, earlier end) and says "about" for an SRP_READ date it shows.
  - Confirmed with cluster-notebook 2026-12-27 (their #708; na #623): Participation's `suspended: Boolean!` is the activity's
    own state, true when its SRP comment carries #suspended (the same as `Activity.suspended`, their #705); a circle stopped
    in SRP without the tag reads false. The history then reads "(suspended)" (activity-ui #50/#52).
  - Confirmed with cluster-notebook 2026-12-26 (their #689; na #613): `srpUnreadableRecords(cluster)` (cluster name,
    optional) lists each person whose latest finished check set records aside, oldest check first: `person` (PersonSummary),
    `checkedAt`, `records { section listName reason studyItem }`. `section` is BOOKS_AND_COURSES or ACTIVITY_HISTORY;
    `listName` is null for ACTIVITY_HISTORY; `studyItem` is null when it couldn't be read; `reason` holds SRP key names and
    codes only. An Administrator gets everyone, a CSO their clusters, anyone else an empty list (not FORBIDDEN). A person's
    next check that reads everything takes them off. The Admin page shows it as "SRP records that couldn't be read".
  - Confirmed with cluster-notebook 2026-12-26 (their #689; na #613): the person check (`PersonSrpActivities`) has
    `unreadableRecords { count records { section listName reason studyItem } }`, null for a check from before it. `count` is
    for whoever may see the check; `records` only for an Administrator or a CSO of the person's cluster (null for others;
    `[]` for them when the count is 0). The app says it as activity-ui's (section in words, label from `studyItem`).
  - Confirmed with cluster-notebook 2026-12-26 (their #675; na #611): a failed person check may carry `errorDetail`, our own
    labels only (stage, srp-client operation, field), never SRP's message text, sent only to Administrators and CSOs. The
    app shows it as one grey line under "Couldn't check.".
  - Confirmed with cluster-notebook 2026-12-25 (their #663, live at 74747ca): `activityOpen`, whether the activity is still
    open. An entry with `current` false, `completed` false and `activityOpen` true is someone who left a running
    activity; the app shows it as "· left".
- Rosters are read with each locality read request (srp-client `activity-rosters`), not live.
- The People card shows 🎓 (facilitating) and 📖 (participating) on rows, "Participating" and "Facilitating" filters, and
  an Activities section in every reader's panel: current entries first, then the server's order.

## Hiding people, confirmed with cluster-notebook 2026-11-23

Phase 4, cluster-notebook PR #54 (27ac384, live in production).

- `PersonHide { hiddenAt: DateTime!  hiddenBy: PersonSummary  reason: String }`. A hide is per person, per nucleus.
  `hiddenBy` is null only for a hide not made by a signed-in person.
- `NucleusPerson.hidden: Boolean!` and `NucleusPerson.hide: PersonHide`. `hide` is null unless the person is hidden
  there and the caller can edit that nucleus.
- `Nucleus.people(includeHidden: Boolean = false)` and `Nucleus.workers(role: String!, includeHidden: Boolean = false)`.
  The defaults leave hidden people out, so counts and lists need no change.
- `hideIndividual(individualId, nucleusName, reason)` and `unhideIndividual(individualId, nucleusName)` return
  `NucleusPerson`.
  - `FORBIDDEN` unless the caller can edit the nucleus. Null for an unknown nucleus.
  - `NOT_AT_NUCLEUS` when the person is neither a role holder nor a resident there.
  - Repeats are no-ops. Hiding someone already hidden keeps the original reason.
  - `unhideIndividual` also works for someone hidden there who has since left (the result has roles [], isResident
    false, hidden false).
- `updateNucleusWorkers(nucleusName, role, personIds, includesHidden: Boolean = false)`. Note the spelling: the
  field arguments use `includeHidden`, the mutation argument uses `includesHidden`.
  - With `includesHidden` false, hidden holders missing from `personIds` are kept.
  - With `includesHidden` true, `personIds` is authoritative for everyone.
  - Either way, a hidden person newly given the role is unhidden. A resident (move) does not unhide.
- `Query.hiddenPeople(clusterName)` returns `HiddenPerson { individual, nucleusName, roles, isResident, hide }`. It is for
  Administrator or CSO of the cluster (or above), and returns [] for an unknown cluster. It is for the later
  review dashboard, not used yet.
- `hide` is editor-only (`canWrite` on the nucleus).
- Confirmed with cluster-notebook 2026-11-24: `moveIndividuals` never touches hides; a hide ends only through
  `unhideIndividual`. There is no hide or unhide across all nuclei. After a move away from N the person is still hidden
  at N and `hiddenPeople` still lists them "from N" (isResident false). At a new nucleus M they are visible unless they
  also have a hide at M. cluster-notebook prefers that a move not unhide on the server (SRP can refuse and undo a move,
  but an unhide would stay); a client that wants both calls `unhideIndividual(id, N)` after a successful move.
  This app does (owner 2026-11-24): the Admin page's Move unhides everyone it placed, in every nucleus of the cluster.

How this app uses it:

- The People card reads `people(includeHidden: true)` once and filters hidden rows itself (the Hidden filter, the
  "(hidden here)" tag in "+ Add").
- The card's per-person role writes read `workers(role, includeHidden: true)` and save with `includesHidden: true`, so
  unticking a role on a hidden person works.
- The Overview's name lists and counts keep the defaults.
- "+ Add" unhides a picked hidden person before saving their Resident and roles.

## Admin page, Phase 1, confirmed with cluster-notebook 2026-11-24

cluster-notebook's final shape. Status: in production (2026-11-24).

```graphql
type Query {
  isAdministrator: Boolean!                                  # exists
  adminClusters: [Cluster!]!
  me: PersonSummary
  searchPeople(clusterName: String!, search: String!, limit: Int = 20): [AdminPerson!]!
  individualRoles(individualId: String!): [RoleHolding!]!
  personDetails(individualId: String!, nucleusName: String = null): PersonDetails
  hiddenPeople(clusterName: String!): [HiddenPerson!]!       # exists
  adminPlaces(clusterName: String!): [AdminPlace!]!
  assignableRolesAt(entityId: String!): [RoleGrant!]!
  unlinkedSignIns: [UnlinkedSignIn!]!                        # Administrator only
}
type AdminPlace { id: String!  name: String!  type: String!  parentId: String  parentName: String }  # cluster|locality|setting|nucleus
type AdminPerson { individual: PersonSummary!  ageCategory: AgeCategory  placePath: [String!]!  hasAccess: Boolean!
                   pendingInvitation: Invitation }           # pendingInvitation arrives with Phase 2
type RoleHolding { id: String!  role: String!  entity: AdminPlace  start: Date }   # entity null for Administrator
type UnlinkedSignIn { providerUserId: String!  firstSeenAt: DateTime!  lastSeenAt: DateTime! }
type Mutation {
  grantRole(individualId: String!, role: String!, entityId: String = null): RoleHolding!
  endRole(roleId: String!): Boolean!
  moveIndividuals(...)                                       # exists
  unhideIndividual(individualId: String!, nucleusName: String!): NucleusPerson   # exists
}
```

- `Cluster`, `Locality`, `Setting` and `Nucleus` gain `id: String!`. Names such as "Locality B" repeat, so roles and
  places are chosen by id; nuclei stay keyed by name elsewhere.
- `RoleHolding.entity` and `Invitation.entity` are `AdminPlace`, because `Location` can't represent a nucleus. We ask
  only for `{ id name type }`.
- `AdminPerson.ageCategory` is the existing `AgeCategory` enum (`CHILD | JUNIOR_YOUTH | YOUTH | ADULT`).
- `grantRole`: `entityId` is required except for the role `Administrator` (`ENTITY_REQUIRED`). `role` must be one of
  `ATC`, `CSO`, `CIC`, `LSA`, `ATC-Collaborator`, `CIC-Collaborator`, `abm-assistant`, `accompanier`, `contact`, or
  `Administrator`; anything else is `UNKNOWN_ROLE`. Free-text informal roles still go through `updateNucleusWorkers`.
  Granting a role the person already holds leaves it unchanged. Gated exactly like `assignableRolesAt`.
- `adminClusters`: all clusters for an Administrator; for a CSO, the clusters at or below their role (a CSO role
  above a cluster covers every cluster under it). Empty means no Admin link.
- A CSO (at the cluster or above) and an Administrator can unhide and move anyone in the cluster with no role at the
  nucleus: they inherit WRITE down from the cluster.
- `SELF_LOCKOUT` fires only when `endRole` ends the caller's own last role giving admin standing over a cluster (last
  Administrator, or last CSO covering it).
- A disabled account (after `removeAccess`, Phase 2) is treated as signed out; `removeAccess` also revokes the
  person's pending invitations.
- Error codes: `FORBIDDEN`, `NOT_FOUND`, `UNKNOWN_ROLE`, `ENTITY_REQUIRED`, `SELF_LOCKOUT`, `EMAIL_IN_USE`,
  `ALREADY_HAS_ACCESS`, `INVITATION_PENDING`, `NOT_PENDING`, `BAD_INPUT`, `CLERK_ERROR`, `CLERK_NOT_CONFIGURED`.
- Deploy gating: a field asked for before it is in production breaks the whole query (the People card went down that
  way on 2026-11-23). Branch `feat/admin-page` therefore waits to merge until these fields are live.
- Phase 2 (invitations, `removeAccess`, `accounts`) is recorded in the next section. Phase 3 (`peopleNotInSrp`,
  `changeLog`) is agreed and documented in the spec; it gets its own section here when cluster-notebook confirms its deploy.

## Admin page, Phase 2, confirmed with cluster-notebook 2026-11-24

Invitations and account access. Status: in production, introspected 2026-11-24. This app never calls Clerk's backend
for any of it; cluster-notebook owns the permission check, the Clerk call, the record and the link at first sign-in.

```graphql
type Query {
  invitations(clusterName: String!, status: InvitationStatus): [Invitation!]!
  accounts(clusterName: String!): [AccountInfo!]!
  me: PersonSummary
}
enum InvitationStatus { PENDING ACCEPTED EXPIRED REVOKED }
type Invitation { id: String!  individual: PersonSummary!  email: String!  role: String  entity: AdminPlace
                  status: InvitationStatus!  invitedBy: PersonSummary  createdAt: DateTime!  expiresAt: DateTime!
                  acceptedAt: DateTime  replacedBy: String }
type AccountInfo { individual: PersonSummary!  email: String  provider: String!  createdAt: DateTime!
                   lastSeenAt: DateTime  disabledAt: DateTime }          # email is nullable; provider unused since 2026-12-14
type AdminPerson { ...  pendingInvitation: Invitation }                  # we ask only for { id expiresAt }
type Mutation {
  inviteIndividual(individualId: String!, email: String!, role: String, entityId: String,
                   expiresInDays: Int! = 30, replaceExisting: Boolean! = false): Invitation!
  resendInvitation(id: String!): Invitation!      # revokes the old invitation and issues a new one
  revokeInvitation(id: String!): Invitation!
  removeAccess(individualId: String!, endRoles: Boolean! = false): Boolean!
  restoreAccess(individualId: String!): Boolean!   # deprecated (#249); not called
}
```

- **Standing over the person.** All five access mutations check, in order: (1) `administers_person`: the caller is an
  Administrator, or the person is placed at a location under, or holds a current role at an entity under, a cluster
  the caller administers; otherwise `FORBIDDEN`. (2) `may_manage_access`: the caller is an Administrator, or can end
  every current role the person holds; otherwise `FORBIDDEN`. A role-less person outside the caller's clusters is
  refused. The cluster our route names is not used by these mutations; our `requireAdmin(cluster)` gate is ours alone.
  On these routes we show a 403 as "You can't manage access for this person."
- **Invitation lifecycle.** `PENDING` becomes `ACCEPTED` at first sign-in, `EXPIRED` after `expiresInDays`, or
  `REVOKED` by `revokeInvitation`, by a resend (the old one is revoked, `replacedBy` points at the new one) or by
  `removeAccess`. Resend and revoke also work on an `EXPIRED` invitation (confirmed 2026-11-29): resend returns the new
  pending invitation, and revoke succeeds even if Clerk refuses. Both fail with `NOT_PENDING` only on `ACCEPTED` or
  `REVOKED`. Admin → Roles acts on a person's pending invitation, else their latest expired one. Since 2026-12-14
  (Q207) the app reads every invitation without `status`, and shows neither `acceptedAt` nor `replacedBy` (past
  invitations, #438, would).
- **`CLERK_USER_EXISTS`** (cluster-notebook #148): invite or resend to an email that already has a login. Nothing is
  sent; we say to link that login to the person instead.
- **One account per person.** `accounts.individual_id` is unique. An accepted `replaceExisting: true` invitation
  re-points the account to the new login and re-enables it; without the flag, inviting someone who already has access
  is `ALREADY_HAS_ACCESS` and nothing changes.
- **`removeAccess`** (since cluster-notebook #249, confirmed 2026-12-03) disables the account here, then deletes the
  login in Clerk, and revokes the person's pending invitations; `endRoles: true` also ends their roles. On yourself it
  throws `SELF_LOCKOUT` (we show "You can't remove your own access."). It returns `false` when the person has no
  enabled account: nothing was done (we show "No active login to remove."). `LOGIN_NOT_DELETED` (a GraphQL error,
  data null) means access IS removed and saved but Clerk kept the login: we show the amber note "Access removed; delete
  the login in the Clerk dashboard." and re-read the list. `CLERK_ERROR` no longer comes from this mutation.
- **`restoreAccess`** is deprecated and no longer called: with the login deleted there is nothing to give back (for
  a removed person it refuses with `INVITE_AGAIN`, "Their login was deleted. Invite them again."). A removed row
  offers Invite… instead; send `inviteIndividual` with `replaceExisting: false` at any email. Accepting re-points the
  disabled account to the new login (`ALREADY_HAS_ACCESS` is only for an enabled account).
- **The login email is not the contact email.** It is kept only on the invitation and the account. We show it only on
  the invitation and account rows and never write it anywhere else.
- **No Clerk session-token claim is needed.** At the new user's first sign-in cluster-notebook asks Clerk for their
  invitation, links them, and grants the invitation's role on their first request. Owner setup: only the Clerk secret
  key on Render.
- **Error codes and our wording** (`CODED_ERRORS`): `EMAIL_IN_USE` 409 "This address belongs to someone else.";
  `ALREADY_HAS_ACCESS` 409 "{name} already has access." (the card offers "Replace their login?");
  `INVITATION_PENDING` 409 "An invitation is already pending; resend it instead."; `NOT_PENDING` 409 "This
  invitation is no longer pending."; `BAD_INPUT` 400, upstream message shown; `CLERK_ERROR` 502 "The sign-in service
  refused this: {reason}." or, with no safe reason, "The sign-in service refused this. Try again later."; `CLERK_NOT_CONFIGURED` 503 "Invitations aren't set up yet."
- `pendingInvitation` goes only into the admin search query, never into a query the home page or People card uses.

## Admin page, Phase 3, confirmed with cluster-notebook 2026-11-25

People not in SRP and the change log. Status: in production 2026-11-25. Part B below is confirmed and deployed
2026-11-25 (cluster-notebook 5a0b624); cluster-notebook changed existing queries rather than adding new ones (owner 2026-11-25).

```graphql
peopleNotInSrp(clusterName: String!): [AdminPerson!]!
changeLog(clusterName: String!, before: DateTime, limit: Int! = 100, beforeId: String): [LogEntry!]!
type LogEntry { id: String!  occurredAt: DateTime!  actor: PersonSummary  mutation: String
                entityType: String!  entityId: String!  changeType: String!  changes: JSON! }
```

- `peopleNotInSrp`: people **placed** in the cluster with no SRP link (holding a role there doesn't count); ordered by family name, first name (case-insensitive), id.
- **SRP status and delete** (cluster-notebook #251, confirmed 2026-12-04, owner's Q87). `AdminPerson` gains
  `srpStatus: SrpPersonStatus!` (`IN_SRP` green, `SCHEDULED` yellow, `NOT_GOING` red), `srpStatusReason`
  (`ON_ITS_WAY_TO_SRP` or `MAY_BE_IN_SRP` for SCHEDULED, else null) and `deleteRefusal` (null = this caller may
  delete now, else the code `deletePerson` would return; FORBIDDEN without permission). They cost a few queries per
  row, so we select them on `peopleNotInSrp` only. `deletePerson(individualId: String!): Boolean!` is for an
  Administrator or the CSO of the person's cluster; it removes their roles, hides, items, contacts, cautions,
  space-record entries and past invitations, drops their waiting SRP edits, and archives a household left empty; the
  change log keeps their history. Refusal codes: NOT_FOUND, FORBIDDEN, IN_SRP, MAY_BE_IN_SRP, ON_ITS_WAY_TO_SRP,
  HAS_LOGIN, INVITATION_PENDING, HOUSEHOLD_MEMBERS, ON_A_ROSTER, IN_USE (worded in `lib/admin.ts`). We offer Delete
  only when `deleteRefusal` is null and show the reason otherwise.
- `changeLog`: newest first (`occurredAt` desc, `id` desc). Keyset: strictly older than (`before`, `beforeId`); for Older pass the last row's `occurredAt` and `id`. `limit` 1..500 else `BAD_INPUT`; `beforeId` without `before` is `BAD_INPUT`.
- `entityType` is one of `cluster, locality, setting, nucleus, individual, role_in_ne, person_hide, invitation, account`. `changeType` is one of `create, update, delete`.
- `changes` is `{ field: { old, new } }`; create has `old` null, delete has `new` null, update lists only changed fields; timestamps are ISO strings.
- `actor` is null for the SRP sync, scripts, or anything not done by a signed-in person. `mutation` is the GraphQL mutation name or null.
- Both: same admin gate as `hiddenPeople` (FORBIDDEN otherwise); unknown cluster gives `[]`.
- The Admin page uses `createdAt`/`createdBy` (People not in SRP, "added <date> by <name>") and `entityName` (the Log card's headline; `mutation` and the entity type are the fallback when it is null).

### Part B: confirmed and deployed 2026-11-25 (cluster-notebook 5a0b624)

All additive; nothing Part A calls changed.

```graphql
searchPeople(clusterName: String!, search: String! = "", limit: Int! = 20,
             holdsRole: Boolean = null, hasAccess: Boolean = null): [AdminPerson!]!
type AdminPerson { ...existing...  roles: [RoleHolding!]!  accessRemovedAt: DateTime
                   createdAt: DateTime  createdBy: PersonSummary }
type LogEntry { ...existing...  entityName: String }
```

- No longer used by the app (2026-12-14, Q207: the No account yet card is gone; Admin → Roles uses `adminPeopleList`):
  `holdsRole`, `hasAccess`, `roles` and `accessRemovedAt` below.
- "Role holders without access" is `searchPeople(clusterName, search: "", limit: 1000, holdsRole: true, hasAccess: false)`. There is no maximum limit; the default stays 20. A null filter means no filter.
- `holdsRole: true` is a current recognised role (not Administrator, not promoter/protagonist) at a live place in the cluster. `hasAccess: false` is no enabled account, so removed-access people are included.
- `roles` lists every current role (informal ones included), with the same visibility as `individualRoles`.
- `accessRemovedAt`: when the account was disabled; null if enabled or never had one.
- `createdAt`: from the audit log, null before auditing began. `createdBy`: null for SRP sync, scripts, or before auditing.
- `entityName`: place name; person name for individual, invitation and account; `"<person> · <role> at <place>"` for a role; `"<person> · hidden at <nucleus>"` for a hide; null if the row is gone.
- `pendingInvitation` is null once an invitation expires (only pending, unexpired), so there is no "invitation expired" tag.

## Nucleus ids and names, confirmed with cluster-notebook 2026-11-25

- `Nucleus.id` is a stable uuid that survives renames. The app puts it in the address (`/?nucleus=<id>`) so refresh,
  the browser's back button and shared links keep a nucleus open.
- Today names are unique among live nuclei across **all** clusters, case-sensitive (`NAME_TAKEN`; a pending SRP
  rename also reserves its name). An archived nucleus gives up its name.
- **Owner decision 2026-11-25:** names must be unique within a locality (or cluster, for a nucleus placed on the
  cluster), and may repeat across them. cluster-notebook will ignore case (matches SRP's own clash check).
- Id forms are deployed (cluster-notebook fe01c5d). Each takes the name **or** the id, exactly one, else
  `BAD_INPUT`: `nucleus(name, id)`, `updateNucleus(patch, name, id)`, `deleteNucleus(name, id)`,
  `pushNucleusToSrp(name, id)`, and `nucleusId` beside `nucleusName` on `updateNucleusWorkers`, `hideIndividual`,
  `unhideIndividual`, `updateActivitySummary`, `individuals`, `createIndividual`, `personDetails`.
  `NucleusPatch.parentNucleusId` (null clears; not with `parentNucleusName`). `HiddenPerson.nucleusId: String!`.
  `nucleus(id)` returns null for the same reasons as by name: signed out, unknown, archived, not readable.
- **Still to do before names can repeat:** this app must stop looking nuclei up by name (switch to the id forms
  above, and stop keying permissions by lower-cased name). Then cluster-notebook narrows uniqueness to the locality
  and adds `NucleusPatch.locationId`, since setting names can repeat across localities too.

## Members of a nucleus, confirmed with cluster-notebook 2026-11-26

Not yet deployed. Selecting these fields before
deploy breaks every read, so the app merges only after cluster-notebook confirms they are live.

```graphql
type Nucleus {
  isHome: Boolean!        # has its own Setting (any Neighborhood); inSrp = that Setting is linked to SRP
  inSrp: Boolean!
  memberCount: Int!
  srpPlace: Location      # null unless isHome
}
type Location {
  srpLinked: Boolean!
  homeNucleusId: String
}
input NucleusPatch {
  localityId: String
  membersOnTypeChange: MembersOnTypeChange   # MOVE_IN | END
}
# LogEntry gains: reason: String, names: JSON!
```

- **Residence and membership.** A Neighborhood nucleus has its own Setting. Its residents are the people placed there,
  linked or not. Network and Population nuclei have no Setting; their members hold the informal `member` role in
  `updateNucleusWorkers`. A `member` role on a Neighborhood is refused.
- **`isHome` and `inSrp`.** `isHome && !inSrp` is a Neighborhood that isn't in SRP yet. Residents there are placed at its
  Setting locally, and SRP places them at the projected place until the nucleus is pushed.
- **`srpPlace`** is null unless `isHome`. It is the nucleus's own Setting when that Setting is in SRP. Otherwise it is the
  projection: the nearest ancestor in the same Locality whose Setting is linked, or else the Locality.
- **`memberCount`** counts residents for a Neighborhood and current `member` holders for any other type. Each person
  counts once, whatever roles they hold. Hidden people are left out.
- **Interim locality rule** (for an app that still sends `locationName` or `locationId`). On a Neighborhood, a value that
  points to a Locality acts as `localityId`. Pointing it at the Cluster gives `NEEDS_LOCALITY`. Pointing it at another
  Setting is refused: `SRP_IS_NEIGHBOURHOOD` for a home that is in SRP, and `BAD_INPUT` otherwise.
- **Error codes:**
  - `HAS_MEMBERS {memberCount}`: a non-Neighborhood with members became a Neighborhood without `membersOnTypeChange`.
  - `MOVE_REFUSED {people: [{id, code}]}`: `code` is `FORBIDDEN` or `OTHER_CLUSTER`. Only ids are listed, for privacy.
    `MOVE_IN` is all-or-nothing, so nothing changed.
  - `NEEDS_LOCALITY`: a Neighborhood needs a Locality.
  - `MEMBER_ON_NEIGHBORHOOD`: a `member` role was granted on a Neighborhood.
- **`MOVE_IN` results.** SRP refusals happen later, in the worker, so nothing reports them at once. Outcomes arrive on each
  person's `placeSync`.
- **Refused moves in the log.** The undo that follows an SRP refusal is audited with mutation `srpRefusedMove`, and
  `reason` carries the refusal code. `names` maps every id in a row's `changes` to its current display name. Names are
  resolved when the log is read, so a renamed place shows its current name. An id whose row is gone is left out of the
  map, and the app shows the id.
- **Type null.** A null `nucleusType` means "not decided yet". It is allowed only away from a Setting, and counts as not
  a Neighborhood.
- **Behaviour updates, confirmed with cluster-notebook later on 2026-11-26:**
  - **`Location.homeNucleus`** is now set for unlinked Settings too, so having a `homeNucleus` no longer means "in SRP".
    Use `srpLinked` or `Nucleus.inSrp` to tell. The app uses `homeNucleus` only to find a person's previous nucleus when
    they move in.
  - **A Neighborhood's location is always its own Setting**, including migrated ones that used to sit at a Locality.
    Re-sending that Setting as `locationName` does nothing.
  - **Any other Setting given as `locationName` is `BAD_INPUT`**, and so is moving a nucleus onto another nucleus's
    linked Setting.
  - **`moveIndividuals`** accepts a Locality, any linked Setting, or an unlinked Setting that has a home nucleus.
  - **Pushing an untyped nucleus at a Locality** first makes it a Neighborhood with its own Setting. If it has members,
    the push is refused with `HAS_MEMBERS`. The app doesn't offer Push for an untyped nucleus.
    - **What the app does:** Push is offered for any `isHome && !inSrp` nucleus, as a create, whatever its Setting.
  - **Pushing a Neighborhood** moves each resident's whole SRP household into the new FN (owner's decision).
  - **A move that leaves SRP's placement unchanged** is not sent to SRP. `placeSync` shows it as synced, with code
    `UNCHANGED_IN_SRP`.
  - **`createNucleus` with `srpLocalityName`** returns the new nucleus's own Setting as `location` (type `SETTING`).
  - **Creating a Neighborhood without SRP:** after `createNucleus(name, clusterName)`, one `updateNucleus` with
    `{nucleusType: "Neighborhood", localityId}` leaves it a Neighborhood at its own unlinked Setting in that Locality,
    as a single savepointed change. Send `localityId`, not `locationName`: `locationName` is looked up by name across
    Clusters, Localities and Settings, and names aren't unique (cluster-notebook #41).
  - **`getLocationOptions`** lists every Setting under a readable Locality, including an unpushed Neighborhood's own
    Setting (`srpLinked: false`, `nuclei: [its name]`). Archived Settings are left out (cluster-notebook's members
    branch, 2026-11-26).

## Named counts (the Overview's "(x)"), agreed with cluster-notebook 2026-11-27

Not yet deployed. Selecting `namedCounts` before then breaks every nucleus read, so the app merges only after
cluster-notebook confirms it is live.

```graphql
type Nucleus { namedCounts: NamedCounts! }
type NamedCounts {
  inConversation: Int!            # residents (Neighborhood) or members (other types)
  inEducationalActivities: Int!   # "In core activity": people taking part in an educational activity
  educationalFacilitators: Int!   # people facilitating one
  devotionalHosts: Int!           # hosts and co-hosts of a devotional gathering
  protagonists: Int!              # "Promoting": promoter role holders
  helpingOthers: Int!             # "Helping Others": protagonist role holders
  accompanying: Int!              # accompanier role holders
  nucleiCounted: Int!             # how many nuclei the counts cover; 1 = just this one
}
```

- **cluster-notebook owns every rule** and the app passes no switches. The app shows these as they come. A rule
  change, for example who counts or which nuclei, needs no app change.
- **Scope (owner):** a Neighborhood plus all its Neighborhood descendants, recursively. The walk passes only through
  Neighborhoods and skips archived nuclei. A Network or Population nucleus counts only itself.
- **Each person counts once** across the scope. Today's data has no overlaps, but they can happen: someone who holds
  a role on the parent and lives in a child is among both nuclei's people, and a role can be held on two nuclei.
  Residents never overlap.
- **Hidden people:** a person counts if they qualify at any nucleus in scope where they aren't hidden (owner: "not
  ideal but acceptable for now").
- **Nuclei the caller can't read** are still counted. These are counts, never names (owner).
- **Not affected:**
  - `inCommunityActivities` ("Participating") has no named count.
  - Activity summaries stay per nucleus; they use a different counting strategy (owner).
  - `memberCount` stays this nucleus's own; the app uses it for the type-change prompts.
- **Cost:** about 7 SQL statements whatever the group size. The app re-reads `memberCount` and `namedCounts` after
  every change on the page, through `GET /api/nucleus/counts`.
- **On the Home list (#292, confirmed 2026-12-04):** `nuclei { namedCounts { devotionalHosts educationalFacilitators } }`
  gives each card its number (hosts + facilitators). cluster-notebook batches it for the whole list in
  `nucleus_batch` (their #253); before that each nucleus cost about 7 statements. A Network or Population counts
  itself alone (`nucleiCounted` 1); the counts are never null.

## Parent nucleus rules, confirmed with cluster-notebook 2026-11-27

These are the owner's rules. `updateNucleus` refuses:
- **`PARENT_CYCLE`:** a parent that is the nucleus itself or one of its descendants.
- **`PARENT_OTHER_CLUSTER`:** a parent in another cluster. Also: moving a nucleus to another cluster while it has a
  parent or children in this one.

- **`PARENT_FORBIDDEN`** (cluster-notebook #60): a new parent the caller can't edit. The parent's contacts and
  accompaniers gain access to the child, so this needs edit rights on the parent. Re-setting the current parent or
  clearing it needs none. Checked after the two above.

**Create under a parent** (cluster-notebook #60): `createNucleus(name, clusterName, srpLocalityName?, parentNucleusId?)`
creates the nucleus under that parent in one all-or-nothing call; any refusal creates nothing. Without
`srpLocalityName` it is placed at the parent's Locality, or the Cluster if the parent has none. An unknown parent id is
an uncoded error. The app's "+ Add" on a parent uses this (`createRowData`), so there is no separate parent patch.

The app's Parent Nucleus picker suggests only nuclei in the same cluster that the user can edit (`canWrite`), leaving
out the nucleus and its descendants (`parentOptions` in `web/src/lib/nucleusIdentity.ts`). "+ Add" on a parent shows
only when the user can create in the cluster and edit the parent. The field is free text, though, so a refused value
can still be typed, and the three codes have messages.

## Activity totals (the activities card's group view), confirmed with cluster-notebook 2026-11-27

The owner decided that activity figures roll up by summing, over every nucleus under this one. It was built in cluster-notebook PR #61.

```graphql
Nucleus.activityTotals: ActivityTotals!
type ActivityTotals {
  nucleiCounted: Int!
  devotionalGathering: ActivityCounts!
  childrensClasses: ActivityCounts!
  juniorYouthGroups: ActivityCounts!
  studyCircles: ActivityCounts!
}
type ActivityCounts { number: Int  participants: Int  participantsFof: Int }
```

- **Scope:** this nucleus plus all its live descendants, recursively, **of any type**. The "(x)" named counts cover Neighborhood descendants only.
  - Archived nuclei are skipped. Archiving moves a nucleus's children up to its parent, so no subtree is lost.
  - Children the caller can't read are counted. The totals carry no names.
- **Figures:** each is the sum of each in-scope nucleus's effective value, using the same per-field precedence (override, else SRP-derived) as its own ActivitySummary.
  - A figure is null when no in-scope nucleus has a value for it.
  - A nucleus with no open activities and no override contributes null, not 0.
- **Counting:** `nucleiCounted - 1` is the "With N under it" count. It is a different N from `namedCounts.nucleiCounted`.
- **Read in:** both the nucleus query and the counts refresh (`/api/nucleus/counts`), which runs after each activity save. It's a fixed 3 database queries whatever the tree size.
- **Known limits:**
  - A child not yet pushed to SRP has its SRP activities in the parent's FN, so they show on the parent, and are still counted once.
  - Participants are counted once per activity, as SRP does.
  - A group total typed into a parent's own cells would be counted twice. The card says so in the "This nucleus" view.

## Households, step 1, confirmed with cluster-notebook 2026-11-27

Households are read-only in this step. They were built in cluster-notebook PR #62.

```graphql
Nucleus.namedHouseholds: [Household!]!
PersonSummary.household: Household        # null: the person is in no household
type Household {
  id: String!
  size: Int!
  contact: PersonSummary                  # null if the caller can't read the contact
  members: [PersonSummary!]!
  address: String
}
```

- **Address:** it is filled only on `Nucleus.namedHouseholds`. It is always null on `PersonSummary.household`.
- **Hidden people (owner-approved; cluster-notebook PR #71, merged 2026-11-28):** on `namedHouseholds` for nucleus N, `size` and `members` leave out anyone hidden at N. If the contact is hidden at N, `contact` and `address` are null. `srpState` and `srpProblem` still cover the whole family. `PersonSummary.household` is unchanged, because it has no nucleus to filter by.
- **Residents only:** confirmed with cluster-notebook 2026-11-27 (PR #70). `namedHouseholds` lists only households with at least one resident of the nucleus: someone placed at its own Setting, not counting anyone hidden there. A nucleus that isn't a Neighborhood lists none. The app applies the same rule to its one-person entries, using `isResident`.
- **Person's household:** null means the person is in none.
- **Contact:** null when the caller can't read the contact.
- **Read in:** `getNucleusHouseholds` (the nucleus query), and `household` on each person in `getNucleusPeople` and `getHiddenPeople`.
- **NucleusPerson.address:** confirmed with cluster-notebook 2026-11-27 (PR #63). It is free text, as SRP holds it. It sits beside `individual` on a nucleus person, not inside it. It is null unless the caller may see person details at that nucleus, or when none is recorded. For a household member it equals the contact's address.
- **Selection:** the app reads only `id firstName familyName middleNames nickname inSrp` for the contact and members. It does not read `place`.

## Households, step 2 (editing), confirmed with cluster-notebook 2026-11-27

```graphql
createHousehold(contactId: String!, memberIds: [String!]): Household!
addHouseholdMember(householdId: String!, individualId: String!, fromHouseholdId: String): Household!
removeHouseholdMember(householdId: String!, individualId: String!): Household   # null when the household dissolved
setHouseholdContact(householdId: String!, individualId: String!): Household!
Household.srpState: HouseholdSrpState!   # IN_SRP | WAITING | LOCAL_ONLY
Household.srpProblem: String             # null unless SRP didn't take the change
retryHouseholdSrp(householdId: String!): Household!
takeSrpHousehold(householdId: String!): Household   # null when the household dissolved
```

- **Rights:** the caller must be allowed to move each person a call touches.
  - create: everyone named.
  - add: the person and the contact.
  - remove: the person.
  - setContact: the new contact and the old one.
- **Address:** the returned Household's address is null. The app re-reads `namedHouseholds` afterwards.
- **Error codes (all 409; the app refreshes the list after each):**
  - `CONTACT_MUST_STAY`: the contact can't be removed; make someone else the contact first.
  - `ALREADY_IN_HOUSEHOLD`, `NOT_IN_HOUSEHOLD`: the person's family changed since the list was loaded.
  - `NOT_A_MEMBER`: the person isn't in that household (any more).
  - `DIFFERENT_PLACE`: the person lives at a different place than the household.
  - `HOUSEHOLD_NOT_FOUND`, `INDIVIDUAL_NOT_FOUND`: the family or person no longer exists.
  - `FORBIDDEN` is unchanged (403).
- **srpState:** it is selected wherever `Household` is read (people, hidden people, search, `namedHouseholds`).
- **srpProblem:** confirmed with cluster-notebook 2026-11-27 (PR #67).
  - It is null unless SRP didn't take the change. While set, `srpState` stays WAITING and nothing resends.
  - Codes we word: `SRP_CONFLICT`, `OTHER_HOUSEHOLD_CONTACT`, `PLACE_MISMATCH`, `OUTSIDE_WRITABLE_SCOPE`, `MEMBER_NOT_IN_SRP`, `STATE_CHANGED`, `NOT_CONVERGED`. Any other code gets a generic line with the code.
  - `retryHouseholdSrp` sends ours again; over a conflict, ours wins.
  - `takeSrpHousehold` drops the changes made here; the next read makes it match SRP.
  - `takeSrpHousehold` returns a nullable `Household`: null when nobody is left and the family dissolved. People only in the app leave the family at once; the rest follow SRP on the next read. Confirmed with cluster-notebook 2026-11-27.
  - Both are FORBIDDEN unless the caller may move the household's contact, and `HOUSEHOLD_NOT_FOUND` otherwise.
  - Any edit clears the problem and resends.
- **Moving a person who is in a household:** confirmed with cluster-notebook 2026-11-27 (PR #65).
  - `moveIndividuals` with `withHousehold` moves every member of one of their households, including members the caller can't read.
  - Without `withHousehold` it returns `HOUSEHOLD_MOVES_TOGETHER`, and nobody moves.
  - It is FORBIDDEN unless the caller may move every member.
  - The app always sends `withHousehold: true`.
- **Held move**, confirmed with cluster-notebook 2026-11-29 (their #85): `placeSync` is `pending` with code
  `HOUSEHOLD_DIFFERS_IN_SRP` while SRP's household differs from ours. The move shows here; nothing is sent until they
  match (then it may still be `refused` or `failed` as usual), and moving the person back drops it. The app shows its
  own note and doesn't poll for it. There is no "move only this person" (owner, 2026-11-29): remove them from the
  household first.

## Participation spaces, confirmed with cluster-notebook 2026-11-27 (#66)

- **Schema:**
  - `spaceKinds: [SpaceKind!]! { key label }` is cluster-notebook's list and changes over time. The app reads it and
    does not hard-code it. Current keys: `social_action`, `community_gathering`, `devotional`, `reflection`,
    `expansion`, `visiting`, `other`.
  - `Nucleus.participationSpaces(includeArchived: Boolean = false)` is ordered by name.
  - `ParticipationSpace { id name kind mode: EACH_TIME | RUNNING createdAt archivedAt recordCount: Int! total: Int!
    latestRecord records(limit, offset) people(since, until) }`. `recordCount` and `total` are never null.
  - `ParticipationRecord { id date count note people: [PersonSummary!]! createdAt updatedAt }`. `Date` is ISO
    `YYYY-MM-DD`.
  - `SpacePeople { recordCount people: [SpacePerson { individual: PersonSummary, records }] }`. People come most
    records first. A space's records come newest date first.
- **Writes:**
  - `createParticipationSpace(nucleusId, name, kind, mode)`
  - `updateParticipationSpace(id, name?, kind?, archived?)`
  - `createParticipationRecord(spaceId, date, count, note?, personIds?)`
  - `updateParticipationRecord(id, date?, count?, note?, personIds?)`: only the given fields change. `note: null`
    clears the note, and `personIds` replaces the list.
  - `deleteParticipationRecord(id): Boolean!` archives the record. It stops counting.
- **Permissions:** reads need `canRead` on the nucleus.
  - `updateParticipationSpace` and the three record mutations check `canWrite` on the nucleus that owns the space (for
    a record, its space's nucleus), never on anything the client sends.
  - `createParticipationSpace` checks `canWrite` on the `nucleusId` passed, since that is where the space is created.
  - The app's routes check the same permissions first, but cluster-notebook enforces them too.
- **Errors:** `FORBIDDEN`, `NUCLEUS_NOT_FOUND`, `SPACE_NOT_FOUND`, `RECORD_NOT_FOUND`, `UNKNOWN_KIND`, `NAME_TAKEN`,
  `BAD_INPUT`, `BAD_COUNT`, `NAMED_EXCEED_COUNT`, `OTHER_CLUSTER`, `INDIVIDUAL_NOT_FOUND`, `SPACE_ARCHIVED`. Branch on
  the code, as with the other routes.
- **Counts:** a space with no records has `recordCount` 0 and `latestRecord` null. The app shows "—" for it, never 0.
- **`inSpaces`:** `NucleusPerson.inSpaces: Boolean!` is true for anyone named on a live record of any of the nucleus's
  spaces, archived spaces included, with or without a role. They can be hidden like anyone else. `namedCounts` is
  unchanged: it still counts residents only.
- **SRP:** nothing goes to SRP. Participation is local to cluster-notebook.
- **App side:** the routes are `/api/participation/spaces` and `/api/participation/records`. The People card's
  "Participating" filter uses `inSpaces`. The old roster filter is relabelled "In educational activities".

## Moving a person out

**Requirement (owner, 2026-11-29): users can move a person out of a neighbourhood.** That includes someone whose role
covers only that nucleus and who can't read its parent.

`Nucleus.moveOutPlace: Location` (nullable, their #114; confirmed with cluster-notebook 2026-11-29) is where "move out" goes, readable by whoever can read the nucleus, with the
same value whether or not they can read the parent. The app passes its `id` to `moveIndividuals`. Rule, where `loc` is
the nucleus's location:

1. Not `isHome`, or `loc` null or not a SETTING: null.
2. Not `inSrp`: `srpPlace`, or null.
3. `inSrp`, with a parent that is `inSrp` and whose location is a SETTING in the same Locality as `loc`: that Setting.
4. `inSrp` otherwise (including no parent, or an archived one): the Locality containing `loc`, or null if it has none.

A LOCALITY place has `locality` and `localityId` null and `cluster` set; the app shows `cluster › locality › name`, skipping nulls.

## Editing a person's basic details, confirmed with cluster-notebook 2026-11-29 (issue #172)

Users edit one person at a time from the People card: first and family name, sex, birthdate or estimated birth year, address, phones, emails, and hosting devotionals.

- `personDetails` also returns `firstName familyName sex birthdate birthdateIsEstimated devotionalHost canEdit`, `srp { … }` (what SRP holds, as far as we know; null when the person isn't in SRP) and `fieldSync [{ field status code requestedAt }]` (the latest state per field; a field sent cleanly is left out). `address phones emails` are our values and may be ahead of `srp`.
- `canEdit` follows the rule for moving a person: edit rights on the neighbourhood of the person's place.
- `updatePersonDetails(individualId, nucleusId, patch)` takes one patch per save. In the patch, absent means unchanged and null means clear. Only `familyName`, `address` (for someone not in SRP) and `devotionalHost` may be null. `phones` and `emails` are whole lists. The patch takes `birthdate` or `estimatedBirthYear`, never both. Sending the same patch twice is harmless.
- An estimated birthdate is 1 January of its year, with `birthdateIsEstimated` true. The value is null when unknown (read from SRP): the app then shows the date as a full birthdate and sends nothing unless the user changes it.
- For someone in a household, `address` is the household's address (every member's).
- The save is refused (coded) for: `FORBIDDEN NOT_FOUND FIRST_NAME_REQUIRED SEX_REQUIRED BIRTHDATE_REQUIRED BIRTHDATE_IMPLAUSIBLE BIRTH_TWO_WAYS ADDRESS_REQUIRED HOUSEHOLD_CHANGE_PENDING`.
- `fieldSync.status` is one of `NOT_IN_SRP NOT_SENT_YET ON_ITS_WAY HELD CONFLICT REFUSED FAILED`:
  - The app shows NOT_SENT_YET exactly like ON_ITS_WAY (owner, 2026-11-29).
  - CONFLICT means SRP's value was kept; the field and `srp.<field>` then hold it.
  - FAILED means the worker has stopped retrying; a new edit of the field queues it again.

## A parent nucleus with its child neighbourhoods, confirmed with cluster-notebook 2026-11-30 (their #157; issue #189)

A parent nucleus page shows, by default, itself plus its child neighbourhoods; a switch shows "this neighbourhood only".

- `Nucleus.group(includeChildren: Boolean! = true)` returns:
  - `nuclei { id name }`: this nucleus first, then its children by name;
  - `childCount`: set even with `includeChildren: false`, for the switch label;
  - `people(includeHidden)` and `households`: each with `nucleus { id name }`;
  - `activities`: `ActivityTotals` summed, with `byNucleus` (one row per nucleus, the same four kinds);
  - `namedCounts`;
  - `estimates { totals byNucleus { nucleus figures } }`: the circle's hand-entered figures, summed. Each is null when none is set.
- Children are the Neighborhood descendants the caller may read, walking through Neighborhoods only. A Network or Population nucleus has `childCount` 0.
- One row per person: at the nucleus where they live, otherwise the first nucleus in `nuclei` where they aren't hidden. With `includeHidden`, a nucleus where they aren't hidden wins; a hidden row shows only when every nucleus hides them.
- Hide and personal details follow the caller's rights on the row's own nucleus. Edits work as before, on the row's nucleus.
- A household belongs to the group nucleus where its contact lives. `Household.nucleus` is also set through `namedHouseholds`.
- `people`, `namedHouseholds`, `namedCounts`, `activityTotals` and the estimate fields on `Nucleus` are unchanged. The app reads through `group` only for "including" (and for `childCount`), so pages without children read as before.

## Which nucleus an address is in, agreed with cluster-notebook 2026-12-01 (issue #203)

Home's search also matches addresses, so with hundreds of nuclei a user can find which nucleus an address belongs to.

- `addressSearch(clusterName: String!, search: String!, limit: Int): [AddressHit!]!`, where
  `AddressHit { address  nucleus { id name } (null)  placeName  peopleCount }`.
  - It covers the people placed in the cluster: a household member's address is the contact's.
  - Results are grouped by address and nucleus; words are matched in any order, ignoring case.
- **Visibility:** only addresses of people the caller may edit are matched (the pickers' rule, owner-approved 2026-12-01). Open to any signed-in user; it returns [] where they may edit no one.
- **No nucleus:** people at a Locality or the Cluster give `nucleus: null`, and `placeName` names where they are. The app shows "… → Locality B (no nucleus)".
- **Cost:** a fixed number of queries whatever the cluster's size; no index.
- **App:** one call per cluster of the user's nuclei, 300 ms after typing stops, 2+ characters, limit 20.

## Addresses (person edit stage 4a), confirmed with cluster-notebook 2026-12-02 (their #181; issue #216)

- `NucleusPerson.addressParts` and `PersonDetails.addressParts`: `AddressParts {number street streetKey building buildingKey unit}`,
  null when the address is hidden or nothing in it is recognised ("Other"). A building has no street: with a house
  number it's a street, without one a building, unless a street word says otherwise ("Elm St, Apt 3"). Keys are
  normalised for grouping ("S. Elm St" / "South Elm Street"; "Elm Apts" / "Elm Apartments"); street and building are as written.
- `nucleus.group(includeChildren).addressBook {streets [AddressName {name key}] buildings [AddressName {name key}]}`: each key
  once under its most used spelling, from the group's people whose details the caller may see (empty otherwise),
  sorted by name. Group headers use the book's name for the key. Stage 4b's merges feed the same book.

## Address merges and locations (person edit stage 4b), confirmed with cluster-notebook 2026-12-02 (their #183; issue #218)

- Merges (Administrator/CSO of the cluster): `addressAliases(clusterName)` → `[AddressAlias {kind aliasName aliasKey name key}]`;
  `mergeAddressNames(clusterName, kind: STREET|BUILDING, alias, name)` with both names as typed; `unmergeAddressNames(clusterName,
  kind, alias)` → Boolean (false when there was no such merge). Merges stay flat and change grouping and suggestions only
  (`addressParts` keys and `addressBook`), never an address. Codes: ADDRESS_NAME_REQUIRED, ADDRESS_MERGE_SAME, NOT_FOUND.
- `recordLocation(individualId, lat, lng, accuracy)` → `AddressLocation {lat lng accuracy recordedAt}`, for whoever may edit the
  person. ADDRESS_NOT_RECOGNISED when the address names no building and no street with a number; BAD_LOCATION.
- `PersonDetails.location`: the latest recorded for that address, shared by everyone at the same building, or the same street
  and number. Not on NucleusPerson or Household (not needed yet).

## Comment items (person edit stage 2a), agreed with cluster-notebook 2026-12-02 (their #177; issue #212)

- `PersonDetails.items: [PersonItem {definitionId name kind value values options { key label } canEdit}]`: only items
  that apply to the person and that the caller may see, live definitions only, in admin order. The app filters nothing.
- Kinds: `MARKER` (value `"true"` or null), `VALUE` (free text, at most 200 characters after trimming), `CHOICE`
  (value is an option key), `PROGRAMS` (`values` holds option keys).
- `PersonDetailsPatch.items: [ItemValueInput {definitionId value values}]`, changed items only, in the same single
  `updatePersonDetails` save. Null clears. The app sends `value` for MARKER/VALUE/CHOICE and `values` for PROGRAMS.
- Refusals (the whole save is refused): `ITEM_NOT_EDITABLE`, `ITEM_BAD_VALUE`, `ITEM_VALUE_TOO_LONG`.
- Definitions (Administrator/CSO, gated by `administeredClusters`): `itemDefinitions(clusterName, includeRetired)`,
  `createItemDefinition(clusterName, input)`, `updateItemDefinition(id, input)` (the whole definition; an option's
  `key` keeps that option), `retireItemDefinition(id)`, `restoreItemDefinition(id)`. Codes: `ITEM_NAME_REQUIRED`,
  `ITEM_NAME_TOO_LONG` (80), `ITEM_NAME_IN_USE`, `ITEM_BAD_OPTIONS`, `ITEM_BAD_PLACE`, `ITEM_BAD_TAG`, `UNKNOWN_ROLE`,
  `KIND_IN_USE`, `OPTION_IN_USE`.
- Admin-only fields (`srpComments`, later `comment` and `caution.reason`) are null for everyone else, never an error.
- SRP tags (definition, option and each variant): a letter or digit first, then letters, digits, `-`, `_` or `.`, at
  most 40 characters, with no `#` or `=`; cluster-notebook writes those (`#hispanic`, `#SCH=Elm School`).
- Roles for seeRoles/editRoles (exact strings): accompanier, contact, ATC, ATC-Collaborator, CIC, CIC-Collaborator, LSA,
  abm-assistant. Administrator and CSO of the cluster always may, so they aren't offered.
- appliesToPlaces: any place id from `adminPlaces`; the app offers localities and nuclei.

## Contacts (person edit stage 3), confirmed with cluster-notebook 2026-12-02 (issue #221)

A person's contacts (usually a child's parents). They are kept in our app only and never sent to SRP.

- `enum ContactRelationship { MOTHER FATHER GUARDIAN OTHER }`
- `type PersonContact { id: String!, relationship: ContactRelationship!, name: String, phone: String, email: String }`. Each contact has one phone and one email.
- `PersonDetails` gains `contacts: [PersonContact!]!` (in order) and `canEditContacts: Boolean!`.
  - The list is empty when `canEditContacts` is false.
  - Who may see and edit contacts is fixed: anyone who may edit the person, and an Administrator or CSO always.
  - The planned `contactSettings` / `setContactSettings` were dropped.
- `PersonDetailsPatch.contacts: [ContactInput!]` (`ContactInput { id: String, relationship: ContactRelationship!, name, phone, email }`) goes in the same `updatePersonDetails` save. It is the whole list, in order, like phones:
  - a contact with an id is kept and updated;
  - a contact without an id is added;
  - a contact left out is removed (archived).

  The app sends the list only when it changed. Empty values are sent as null, and a new row left blank is dropped.
- Refusals, by `extensions.code`:
  - `CONTACT_EMPTY`: a contact needs a name, phone or email.
  - `CONTACT_NAME_TOO_LONG`: the name is over 80 characters.
  - `CONTACT_VALUE_TOO_LONG`: a phone or email is over 200 characters.
  - `CONTACT_NOT_FOUND`: the id is unknown.
  - `FORBIDDEN`.

## Cautions (person edit stage 5), confirmed with cluster-notebook 2026-12-02 (their #190; issue #228)

A short warning on a person ("call the CSO before visiting"), kept in our app only and never sent to SRP.

- `type Caution { warning: String!, reason: String, setAt: DateTime!, canEdit: Boolean! }`:
  - `reason` is null unless the caller is an Administrator or CSO of the person's cluster;
  - `canEdit` is true only for them.
- `PersonDetails.caution: Caution` (null when none is set) and `PersonDetails.canEditCaution: Boolean!`, which is true for an Administrator or CSO of the person's cluster even when no caution is set.
- `NucleusPerson.cautionWarning: String` (null when none), for the ⚠ in lists. It is loaded once for the whole list.
- `setCaution(individualId, warning, reason): Caution!` replaces any caution; the same values change nothing. `clearCaution(individualId): Boolean!` returns false when none was set.
- Codes:
  - `FORBIDDEN` (not an Administrator or CSO);
  - `NOT_FOUND`;
  - `CAUTION_WARNING_REQUIRED`;
  - `CAUTION_TOO_LONG` (a warning over 200 characters or a reason over 1,000, after trimming).

## Home: search for a person, confirmed with cluster-notebook 2026-12-02 (issue #220)

- `findPeople(search: String!, limit: Int = 10): PersonMatches!`, where `PersonMatches { people: [PersonMatch!]!, more: Boolean! }` and `PersonMatch { individual: PersonSummary!, homeNucleus: NucleusRef }` (null means no nucleus).
- `findPeople(..., includeArchived: Boolean = false)` (their #396, owner's Q174; issue #350): archived people are left out
  unless it's true, and then only for an Administrator or CSO of each one's cluster (ignored per person, no error, for
  anyone else). An archived result has `individual.archivedAt` set. Home sends it from "Include archived", shown to
  those with the Admin link.
  - Every word typed must appear in the first name, family name or nickname, ignoring case and accents.
  - Results are ordered by family name, then first name.
  - `limit` runs from 1 to 50, and `more` means there are more matches the caller may see.
  - Fewer than 2 characters returns nothing. `FORBIDDEN` when not signed in.
  - Only people the caller may open are returned, hidden people included. There is no app-side permission check (`/api/people-search`, which needs only a signed-in user).
- `PersonDetails.homeNucleus: NucleusRef` gives the popup its link to the nucleus.
- `personDetails` without a nucleus opens anyone the search returns, and returns null for anyone else. `GET /api/person-details` without `nucleus` relies on that.
- From a search result, the popup always reads `personDetails` without a nucleus. The person's home nucleus may be one whose details the caller can't see, for example when they were found through a role elsewhere.
- `updatePersonDetails(individualId, patch, nucleusId?)`: `nucleusId` is optional, and the rule is still canEdit. With a nucleus, the app still sends the original `String!` mutation. `PATCH /api/person-details` and `POST /api/person-location` without `nucleus` leave the check to the server.
- `PersonMatch.individual` is the same PersonSummary, so `household { size }` can be selected.

## Items sent to SRP (person edit stage 2b), confirmed with cluster-notebook 2026-12-02 (their #188; issue #226)

- `PersonField` gains `ITEM`, and `PersonFieldSync` gains `definitionId` (null on basic fields). There is one ITEM row per mapped item that a waiting edit changed, with the usual statuses. Until the owner switches COMMENTS on, they read `NOT_SENT_YET` (`SRP_CANNOT_TAKE_YET`).
- `REFUSED` with code `COMMENTS_LAYOUT` on an ITEM row means SRP's comment needs tidying in SRP first.
- Save refusals:
  - `ITEM_VALUE_NOT_TAGGABLE`: a tagged VALUE takes one word, with no spaces, no `#` and no trailing punctuation.
  - `COMMENT_TOO_LONG`: SRP's comment would pass 4,000 characters.
- Definition refusal: `ITEM_TAG_IN_USE`, when a tag or variant is already used by another item in the cluster, retired ones included.
- Tags now start and end with a letter or digit.
- A CHOICE with an `srpTag` needs a distinct `srpTag` on every option, and no option's tag may equal another option's label (`ITEM_BAD_OPTIONS`). It is written `#TAG=<option srpTag>`.
- `PersonDetails.comment { segments { text definitionId } }`: `definitionId` is null for text not converted to an item.
- `comment` and `srpComments` are null unless the caller is an Administrator or CSO of the cluster.

## Entries by year (Summer of Service), confirmed with cluster-notebook 2026-12-02 (their #206, PR #207; issue #231)

- `ItemKind` gains `ENTRIES`. `PersonItem.entries: [ItemEntry!]` (null when none); its `options` are the programs. `ItemEntry { year: Int!, program: String! (option key), name: String, session: Int, ageCategory: AgeCategory }`. `ageCategory` is the stored category; null means it wasn't known when the entry was made.
- The person's own category, for filling it in when adding, is `PersonDetails.individual.ageCategory`.
- Saving: `ItemValueInput.entries: [ItemEntryInput!]`, the whole list in order; an empty list clears it. `ItemEntryInput { year!, program!, name, session, ageCategory }`; leaving out `ageCategory` means the person's own.
- Checks (`ITEM_BAD_VALUE`): year 1900–2100; a program of the item; name `^[A-Za-z0-9]*[A-Za-z][A-Za-z0-9]*$`, 40 at most (it becomes part of SRP's tag); session 1–99; no duplicates. A duplicate is the same year, program, name (ignoring case) and session; no name and no session count as values.
- Quick fill: `itemEntryYears(definitionId): [Int!]!`, newest first. `itemEntryChoices(definitionId, year): [{ program, name, session, people }]`: the year's combinations people have (people = count) and that year's known entries (people 0 when nobody has them yet), ordered by program in option order, then name ignoring case (none first), then session (none first). Both are FORBIDDEN unless the caller could see the item for someone in its cluster; the app then offers typing the entry in.
- Admin: `ItemDefinition.known: [ItemEntry!]!`; `ItemDefinitionInput.known` is optional (default []), left out for other kinds (a non-empty list there is `ITEM_BAD_OPTIONS`). A known entry's program is an option's key or its tag, so a program added in the same save can be used. Its `ageCategory` is ignored, it is checked like a person's entry, and duplicates are merged. An ENTRIES item needs an SRP tag on the item and on every program (`ITEM_BAD_OPTIONS`).
- SRP: like any tagged item, an `ITEM` fieldSync row with its definitionId when an edit changes its tags, with the same statuses and codes. Changing only an age category doesn't touch SRP.

## Multi-choice items as tags, confirmed with cluster-notebook 2026-12-02 (their PR #211; issue #234)

- **Display:** `enum ItemDisplay { CHECKBOXES, TAGS }`, read as `PersonItem.display` and `ItemDefinition.display`. The default is CHECKBOXES.
  - `ItemDefinitionInput.display` is admin-only, like the rest of the definition, and allowed only on PROGRAMS (ITEM_BAD_OPTIONS otherwise).
  - Left out or null, the current setting is kept. The app sends it only for PROGRAMS.
- **New options:** `ItemValueInput.newOptions: [String!]`, sent with `values`, the keys already chosen.
  - Each label is first matched to an option of the item, ignoring case, spacing and accents, and against its tag and variants. A match is simply chosen, so "Espanol" chooses "Español".
  - The rest are created and chosen in the same `updatePersonDetails` write, so an abandoned edit leaves nothing behind.
  - Allowed only on items shown as TAGS, and only to whoever may edit the item for this person. Otherwise ITEM_NEW_OPTION_NOT_ALLOWED.
  - The order of `values` in the answer follows what was sent; it isn't sorted into option order.
- **Tags:** the label keeps what was typed. The server derives the tag by folding accents and keeping spaces, and the result must pass the tag rule: letters, digits, spaces and `_ . / -`, starting and ending with a letter or digit, 40 characters at most. SRP gets `#Espanol;`.
- **Refusals,** shown as worded by the server:
  - ITEM_BAD_NEW_OPTION: "An option can use letters, digits, spaces and . / - _ (at most 40 characters), starting and ending with a letter or digit."
  - ITEM_TAG_IN_USE: names the other item, for example "That tag is already used by Race."
- **Who sees the options:** `PersonDetails.items[].options` is served to anyone who can see the item, so suggestions need no admin rights.
- **Sync:** a person's new value gives the usual ITEM fieldSync row. Creating the option is a definition change: audited, never queued for SRP.
- **Tidying:** admins rename or remove options on the Items card. There is no merge yet.

## Activity details, step 1 (read only, plus admin linking), confirmed with cluster-notebook 2026-12-03 (their #219; issue #257)

- **Activity**: `id`, `activityType` (`cc`, `jyg`, `sc`), `title` (composed by cluster-notebook: "<current item name>, <locality>"; a finished activity uses its last completed item), `startDate`, `endDate`, `completed`, `suspended` (true when SRP's comment carries #suspended; the top line then says "Suspended", #651), `startDatePrecision` and `endDatePrecision` (DAY, MONTH or YEAR, null meaning to the day; cluster-notebook #785, also on ActivityStudyItem; the dates are then shown as "Sep 2025" or "2025", #655), `nucleusId` (null = not linked), `placeName` (the nucleus, else the locality), `localityName` (where it is held now), `linkedHere`, `commentTags` (chips) and `comments` (SRP's comment as SRP holds it, shown collapsed at the bottom of the page, #263; `commentText`, the rest without tags, is not used), `srpParticipants`, `facilitators` and `participants` (current), `currentStudyItem`, `completedStudyItems` (newest first).
  - Confirmed with cluster-notebook 2026-12-30 (#651, activity-ui #77): on an open activity, `facilitators` and `participants` list current people only; the current item's lists keep whoever stopped coming with `current: false`, so a study circle's rows come from those (unticked, greyed; tick back = ADD_PERSON, untick = REMOVE_PERSON). On a finished circle, a participant's Completed box reads the book's own mark (`completedStudyItems[0].participants[].completed`, changed by CORRECT), not the activity's roster flag; a tutor's is `current` on `facilitators` (ENDED_CURRENT, where `canMarkCurrent`); the bin is ENDED_REMOVE.
- **Roster**: `people { individualId firstName familyName coFacilitator completed }`, `others` (hidden, not readable or not in our records), `outsideRegion`, `total` (= people + others + outsideRegion). The app shows `total` as the count.
- **ActivityStudyItem**: `name` is the label people recognise ("Grade 2", "Book 1"); `title` the long name ("Reflections on the Life of the Spirit", often the same as name); `shortName` SRP's code ("B1"). The app shows name, then title when it differs. Each item has its own dates, `completedCount` and rosters.
- **Queries**: `Nucleus.group(includeChildren).activityList` (running first, then newest start; grouped by `nucleusId` in the app, in the order of `group.nuclei`); `activity(id)` (null when not visible); `unlinkedActivities(clusterId)` (cluster admins; by locality, running first; keeps activities an admin linked here, with `linkedHere: true`).
- **Mutations** (cluster admin, each returns the Activity): `linkActivity(activityId, nucleusId)` (linking one already linked here moves it), `unlinkActivity(activityId)`. The link is kept in cluster-notebook only for now and wins over SRP's placement on later reads.
- **Refusals**: FORBIDDEN, NOT_FOUND (unknown activity, or unknown or archived nucleus), ACTIVITY_LINKED_BY_SRP, NUCLEUS_OTHER_CLUSTER, NOT_LINKED_HERE. (Step 1 also refused a neighbourhood SRP has with NUCLEUS_IN_SRP; since #259 such a link is queued and sets the activity's neighbourhood in SRP. Unlink puts the activity back where it was before the link.)
- **adminPlaces**: `inSrp` on each nucleus (true or false; null for other places), so the picker can say which links update SRP.

## Activity changes, steps 2+3 (guided changes sent to SRP), confirmed with cluster-notebook 2026-12-03 (their #225; issue #259)

- Every change goes to SRP; our data changes only once SRP confirms it (the worker then re-reads the activity). Each kind ships turned off: it waits PENDING with code `SRP_CANNOT_TAKE_YET` until the owner turns it on after a watched first send.
- **RosterPerson.current**: an item's roster lists everyone who took part, those no longer coming with `current: false`. Ignored on completed items.
- **Activity.pendingChanges** and **NucleusGroup.pendingActivityCreates**: `ActivityChange { id activityId kind summary status code message requestedAt people { individualId name role completed continues addedBefore } endDate item { name startDate } next { name startDate } startDate activityType nucleusId }` (the detail fields from cn #239, so the app draws a waiting change after a reload too, #274); `activityId` is null for a create until SRP confirms. Kinds ADD_PERSON, REMOVE_PERSON, COMPLETE, SUSPEND, CREATE, LINK, CORRECT; statuses PENDING, SENDING, DONE, REFUSED (code `SRP_REFUSED`, `message` is SRP's reason; or `SRP_CHANGED`: SRP had another grade in progress, nothing sent), FAILED (code `OUTCOME_UNKNOWN`: it may have reached SRP; never retried). Open changes and refused or failed ones (until dismissed) are listed.
- **studyItems(activityType)**: `{ name shortName title sequence }` in SRP's order; a change names an item by `name`. SRP's "Next Grade" rule isn't available, so the app defaults to the item after the current one.
- **Mutations**, each returning the ActivityChange: `addActivityPerson` and `removeActivityPerson(activityId, individualId, role: ActivityRole)` (FACILITATOR or PARTICIPANT; adding someone not current makes them current again); `completeStudyItem(activityId, endDate, marks: [ActivityMarkInput], addedBefore: [ActivityPersonInput], next: NextStudyItemInput)` (`next` null ends the activity, and is always null for a study circle; anyone not in `marks` keeps SRP's default, completed; `next.continuing` takes ids of any role, and anyone current not listed stops, except people the caller can't see and people SRP holds only by name, who always continue); `suspendActivity(activityId, endDate)`; `createActivity(activityType: String, nucleusId, startDate, studyItem, facilitators, participants)`; `correctCompletedItem(activityId, studyItem, itemStartDate, individualId, completed: Boolean!)` (adds someone not on the item, or changes their mark); removal from a completed item is its own mutation, `removeFromCompletedItem`, which the app doesn't use yet; `cancelActivityChange(changeId)` (only while PENDING). Confirmed with cluster-notebook 2026-12-29 (#635): a cancel needs only the right to make that change, not `canRemove`; once the change is on its way it is refused with `ALREADY_SENDING`; a remove of someone whose add hasn't been done is refused (`NOT_ON_ITEM`) and nothing queues behind an add. So the app gives a waiting add's drawn entry a "−" that cancels it while PENDING, none while SENDING, and the real entry's own `canRemove` once SRP has it. People kept here only (`KEPT_HERE`) are on the roster at once with their own `canRemove`; `dismissActivityChange(changeId)` (a REFUSED or FAILED change).
- **Delete an activity** (#637; confirmed with cluster-notebook 2026-12-29, their #762/#763): `Activity.canDelete: Boolean!` (an Administrator, or a CSO whose area holds it; any type, open or ended; DELETE is in `changeKinds` by the same rule) and `Activity.deleteImpact { gatherings gatheringNotes tutorNotes }` (null unless canDelete; tutorNotes null while tutor notes are kept). `deleteActivity(activityId)` returns an ActivityChange of kind DELETE: DONE with `DELETED_HERE` (activityId null) when SRP doesn't have it, otherwise it waits, and SRP's copy and its participation records go first; until sending DELETE is turned on (owner's canary, SRP-253) it waits PENDING `SRP_CANNOT_TAKE_YET` and only a cluster administrator may ask. Its gatherings, rosters, study items and other waiting changes go with it; each person on it has their books read again. Refusals: FORBIDDEN, NOT_FOUND, CHANGE_PENDING, PART_OF_MERGE, ALREADY_ASKED, NOT_YET_AVAILABLE; any other change to it while its delete waits: BEING_DELETED. The page shows activity-ui's DeleteZone (`activityDeleteLabel`, `activityDeleteNotice`, `deleteZoneCount`) and goes back after.
- **Refusals at request time**: FORBIDDEN, NOT_FOUND, CHANGE_PENDING (a completion, suspension or link of the activity is still open), PERSON_NOT_IN_SRP, ACTIVITY_NOT_IN_SRP, NOT_WRITABLE, ACTIVITY_COMPLETED, NO_CURRENT_ITEM, NO_NEXT_FOR_STUDY_CIRCLE, UNKNOWN_STUDY_ITEM, BAD_DATE, NOT_ON_ITEM, NUCLEUS_OTHER_CLUSTER, END_WITH_TEACHER_NOT_CURRENT (ending or suspending a CC/JYG whose teacher has left; moving to a next grade works), PERSON_DETAILS_MISSING (a person SRP doesn't have yet, without sex, birthdate or a place). PERSON_NOT_IN_SRP comes only from removing someone SRP doesn't have (cn #235).
- Since cn #235 (srp-client 0.8.2), add, addedBefore, create and correct may name someone SRP doesn't have; cluster-notebook creates them in SRP first. Offered when `Activity.canAddPeopleNotInSrp` / `Nucleus.activityPeopleNotInSrpAllowed` (the changeKinds rule).

## SRP reads per locality, confirmed with cluster-notebook 2026-12-03 (their #237; issue #264)

- `lastReads: [LocalityRead!]!`, for cluster administrators (empty for anyone else): `cluster` and `locality` (SRP's names; reads are keyed by name), `lastFinishedAt`, `lastDoneAt`, `lastFullRostersAt` (ISO DateTime or null), `lastStatus` ("done", "failed", "abandoned" or null), `openStatus` ("pending", "running", "paused" or null), `pausedReason` (set only when paused), `lastRequestedBy` ("schedule" or the person's note). Sorted by cluster, then locality.
- A paused read blocks that locality's reads until it is resumed or abandoned from the worker CLI; the app only shows it.

## When activity lists were last read, confirmed with cluster-notebook 2026-12-06 (their #312; issue #321)

- Rosters are read with each locality read, not live, and a read may skip them. So each locality has a "rosters last read" time: the `finishedAt` of the latest read of that locality whose rosters part (incremental or full) completed. A later read without rosters, or a failed or paused read, doesn't move it. `DateTime` (ISO 8601 with offset), null when that locality's rosters have never been read.
- `Activity.rostersReadAt` (beside `localityName`), `Participation.localityName` and `Participation.rostersReadAt`, and `LocalityRead.lastRostersReadAt` on `lastReads` (`lastDoneAt` is later when a read skipped rosters). Matched by locality name. Visible by the same rules as the object it is on; `lastReads` stays for cluster administrators.
- The app shows "Activity list as of 3 days ago" on the activity page, one "<Locality> activities as of …" line per locality under a person's activities, and on the Admin SRP reads card "Rosters read: …" with a hint when later reads skipped them.

## A person's activities as SRP lists them, confirmed with cluster-notebook 2026-12-06 (their #315; issue #323)

- `checkSrpActivities(individualId: String!): PersonSrpActivities!` queues one SRP lookup and wakes the worker at once (seconds when idle; after queued edits and at most one read step when busy; PENDING with `startedAt` null while the worker is suspended). If a check is pending, or one finished DONE or NOT_FOUND less than 6 hours ago, it returns that instead; a FAILED one is retried. Allowed by findPeople's rule (an Administrator, a CSO of the person's cluster, or whoever can see People-card details at one of their nuclei); FORBIDDEN or NOT_FOUND otherwise. Also `PersonDetails.srpActivities` (null before the first check).
- Confirmed with cluster-notebook 2026-12-12 (issue #368, the SRP login loop): `Query.personSrpActivities(individualId:
  String!): PersonSrpActivities` reads the latest check and never queues one; null if none was asked. Same permission as
  checkSrpActivities. A FAILED check is not asked again for 10 minutes from `checkedAt`: during that, checkSrpActivities
  returns the same FAILED check and queues nothing, and `retryAfter` is set (null otherwise). The app asks once when the
  section opens, then polls only with personSrpActivities every 15 s, stops at DONE, NOT_FOUND or FAILED, and gives up after
  3 minutes. Try again shows once `retryAfter` has passed.
- Confirmed with cluster-notebook 2026-12-30 (their #782/#783; na #651, owner tutor Q69 all A): the roster bin on an open
  activity of any type is `deletePersonFromActivity(activityId, individualId, role): ActivityChange` (kind DELETE_PERSON):
  someone added by mistake leaves the activity and every item they're on, and SRP loses their participation. Someone
  kept here only goes at once (code KEPT_HERE); a PENDING add of them is cancelled and returned instead (ALREADY_SENDING
  once sent). Offered where `changeKinds` has DELETE_PERSON (today only a cluster administrator, until SRP-258) and
  `RosterPerson.canDelete` (open activity's roster or its current item's; false on ended activities and completed
  items). Refusals: NOT_FOUND, FORBIDDEN, NOT_YET_AVAILABLE, BAD_ROLE, ACTIVITY_NOT_IN_SRP, ACTIVITY_COMPLETED,
  NO_CURRENT_ITEM, CHANGE_PENDING, NOT_ON_ACTIVITY, ALREADY_ASKED, ALREADY_SENDING, BEING_DELETED. A finished class or
  group shows each completed item as its own section (participants' Completed = CORRECT on that item); the item bin and
  a facilitator's credit (ITEM_CREDIT) wait for their kinds. The app never switches exhaustively on a change's kind.
- Confirmed with cluster-notebook 2026-12-30 (their #791/#792; na #657): SRP searches have a daily budget, mainly holding
  back background work. `PersonSrpActivities.waitingFor` is `SRP_DAILY_LIMIT` on a PENDING check the budget holds (a check
  a person asks for only once the day is fully spent); it goes on the next (UTC) day, null otherwise. The history says
  "Today's limit is reached. Continues tomorrow." and polling stops (activity-ui v0.23.0). Changes carry no such field.
  `Query.srpSearchBudget: SrpSearchBudget` (Administrators and CSOs; null before the worker's first login of the UTC day)
  `{ day, searches, perDay, left, reserveNightly, reserveBulk, bulkChecksPerHour, hardCap, updatedAt }`; the Admin page
  reads `day searches perDay left` and shows "SRP searches today: 212 of 600", nothing when null.
- Confirmed 2026-12-07 (their #363, Q161): `PersonSrpActivities.books` lists the person's Books and Courses records from the latest check ([] before one): `activityType` (children_class, junior_youth_group, study_circle), `studyItem` (short name, shown first), `title` (SRP's long title, shown under it), `role` (participant or facilitator), `completed`, `completedDate`, and `linked` (an activity's roster keeps it, so it's already shown under that activity; the person page leaves those out). SRP's `repeating` and `derived` flags (meaning unconfirmed) and `unit` aren't shown.
- `PersonSrpActivities { status (PENDING|RUNNING|DONE|NOT_FOUND|FAILED), requestedAt, startedAt, checkedAt, error, entries }`; error is NOT_IN_SRP when the person has no SRP link. `SrpActivityEntry { activityId, type (cc|jyg|sc), locality, notReadHere, notOnOurRoster, rostersReadAt, items }`, `SrpActivityItem { title, role (PARTICIPANT|FACILITATOR|CO_FACILITATOR), completed, startDate, completedDate }`. Newest first; dates YYYY-MM-DD. activityId is Activity.id and Participation.activityId (null when not an activity we read); locality is our activity's when we hold it, else SRP's. notOnOurRoster only when we hold the activity, its rosters were read and our roster lacks the person.
- The app asks only when a person's activities are opened (coordinator, 2026-12-06), polls every 15 s while pending, leaves out activities already listed from our rosters, and words each item "Grade 1, children's class, Westbrook (not read here), completed 2023-01".
- Two first checks at once for the same person failed one with INTERNAL (reported 2026-12-06); the app retries once after 2 s.

## Item tags to fix in SRP, confirmed with cluster-notebook 2026-12-03 (their #240, for #213; issue #278)

- `itemTagsToFix(clusterName: String!): [ItemTagToFix!]!`, for an Administrator or CSO of the cluster (FORBIDDEN otherwise; [] for an unknown cluster or one with no item definitions): `individualId`, `name`, `place` (the name of where the person is, "" if not found), `written` (the tag as in SRP), `suggested` (what to write instead), `unknown` (parts no item knows), `nearMiss` (check first: the words may be a note). Sorted by family name, then first name; a person can have several rows; a row goes once the tag is fixed in SRP and read again.
- It names people: the app shows it only on screen (read when opened, `Cache-Control: no-store`), never logged or kept.

## Why a household waits for SRP, confirmed with cluster-notebook 2026-12-03 (their #241/#242; issue #280)

- `Household.srpWaitingReason`: CONTACT_HAS_NO_ADDRESS (WAITING or LOCAL_ONLY), PERSON_CREATE_OFF, PERSON_DETAILS_MISSING, POSSIBLE_DUPLICATE, NO_CONTACT (LOCAL_ONLY), or null. srpProblem wins when set, and can now also be OUTCOME_UNKNOWN or PERSON_CREATE_<code>.
- The app shows only reasons someone can act on, as a next step in the family's row (coordinator, 2026-12-03), and nothing for PERSON_CREATE_OFF. `srpWaitingPerson { individualId name birthYear }` (who the reason is about: the person to edit, the person not in SRP, or the contact) and `srpWaitingMatch` (POSSIBLE_DUPLICATE: the person already in SRP) are null when the caller may not read them (cn #243, #282); the app names them and offers "Edit <name>'s details". An activity change naming a person not in SRP can be refused with POSSIBLE_DUPLICATE (same meaning).

## Nucleus boundaries (map step 5, #297), confirmed with cluster-notebook 2026-12-04 (their #261)

```graphql
type Nucleus { boundaries: [NucleusBoundary!]! }
type NucleusBoundary { kind: String! source: String! name: String! key: String geometry: JSON! validFrom: DateTime! }
```

- **Order:** drawn shapes first, then areas. `[]` when none, never null.
- **kind:** "drawn" (hand-drawn) or "us_block_group" (census block group). Any other kind, or any non-null `key`
  (the block group's GEOID), is an area. `source` is a label only; never branch on it.
- **geometry:** a parsed GeoJSON Polygon or MultiPolygon, [lng, lat] in EPSG:4326, fed to the map as is.
- **Sharing:** a shape can belong to more than one nucleus.
- **Cost:** a few KB per drawn shape, up to about 20 KB per block group. The app reads it only when the nucleus
  page's Map card opens (`GET /api/nucleus/boundaries`), never on Home.
- **Permission:** readable whenever the nucleus is.

### A place's map (#497), confirmed with cluster-notebook 2026-12-20 (their #547)

```graphql
type Place { boundaries: [...]! }  # { kind source name key geometry validFrom nuclei { id name } }
```

- The current shapes of the nuclei in a locality or a cluster (its localities' included), read as above. Each shape comes
  once, with every nucleus it belongs to; a nucleus can be under several shapes. Drawn ones first, then by name.
- A nucleus without a shape isn't listed. A shape has no id.
- The town's own outline (their #551; issue #520): `outline { source name geometry validFrom }` on a locality and on each of a
  cluster's `localities`, null where none is held; a cluster has none of its own. Read with the shapes above, never with the page.
- **Cost:** about 370 KB for the cluster, 250 KB for the largest locality, uncompressed. The app reads it only when the
  page's Map card opens (`GET /api/place/boundaries`).

## Where an imported population came from, confirmed with cluster-notebook 2026-12-05 (their PR #269; issue #307)

- `Nucleus.populationSource: String` (nullable) says where `population` came from when it was imported. The first import is census estimates for block-group nuclei, e.g. "ACS 5-year estimate 2020-2024 (released 2025), census block group acs_pop".
- Null means the figure was entered by hand or read from SRP. Any other change to `population` (a hand edit through `updateNucleus`, an SRP read) clears it; we send nothing new.
- We read it with the nucleus's fields and show it as a small grey note under Total Population ("Census estimate (ACS 2020–2024)", the full text on hover). It is hidden on a parent's group totals and once the figure is edited on the page.

## Census import: households, makeup and area, confirmed with cluster-notebook 2026-12-05 (their PR #286; issue #309)

- `Nucleus.householdsSource: String` and `Nucleus.populationMakeupSource: String` (nullable) work like `populationSource`: set when `households` or `populationMakeup` came from the census import, null when entered by hand or read from SRP, and cleared by any other change.
- For block-group nuclei the imported `populationMakeup` is census shares, e.g. "W 71% · B 14% · H 8% · A 5% · O 2%". W, B and A are White, Black and Asian, each not Hispanic; H is Hispanic or Latino of any race; O is everyone else, including two or more races.
- `Nucleus.areaSqMi: Float` is the neighbourhood's area in square miles, to 2 decimals: census land area for block-group nuclei, measured from the shape for drawn ones. It is not sent to SRP, and it is null if not measured or not a Neighborhood. `Nucleus.areaSource: String` says where it came from.
- We show the same grey source note under Total Households and Makeup of Population, the makeup one with a tap-to-show legend, and "Area: 0.42 sq mi" with its source on the Map card, read only. The area is not on the Home list; it would need adding to the list's batch first.

## Asking for reads of SRP from the Admin page, confirmed with cluster-notebook 2026-12-05 (their #289; issue #311)

A stopgap before timed reads (Q77). Administrator only: a CSO gets FORBIDDEN on the mutations and an empty list.
- `requestSrpRead(locality: String!, fullRosters: Boolean! = false): SrpReadRequest!`. The locality is the name, as in `lastReads`, and the cluster is the worker's own. Refusals: `READ_OPEN` (a read of that locality is already pending, running or paused) and `UNKNOWN_LOCALITY`.
- `resumeSrpRead(id)` resumes a paused or failed read; `abandonSrpRead(id)` abandons a paused one, or one still pending (their #511; pending always means never started, `startedAt` null). Both refuse with `NOT_PAUSED` otherwise, and `NOT_FOUND` for an unknown id.
- `srpReadRequests(limit: Int! = 20, cluster: String = null)`, newest first. Each request has id, cluster, locality, fullRosters and status (pending, running, paused, done, failed or abandoned), plus pausedReason, error, requestedAt, startedAt, finishedAt and requestedBy ("schedule", "worker-cli" or a name). It also has currentPart and parts (name, done), in order.
- `lastReads` gains `openRequestId`, `openRequestedAt` and `openStartedAt`. `openStartedAt` stays null while the worker hasn't taken the request up, which is how we tell when it may be suspended.
- The app shows progress as the parts done over all of them, labelled with the current part. A pending read shows how long it has waited. After 30 minutes it adds that the worker may be busy sending changes, or suspended, since sending queued changes first can hold a read up for a while.
- Confirmed with cluster-notebook 2026-12-05: one worker runs one read at a time, across all localities and clusters, oldest pending first. A running read goes on until it is done, failed or paused. A paused or failed read doesn't hold the others, except a pause whose pausedReason starts with "tagging stopped", which holds every read until it is resumed or abandoned. While the worker is suspended nothing starts. So the app says a pending read is queued behind the running one, or held by a tagging-stopped pause, and gives the suspended-worker warning only when neither applies.
- Confirmed with cluster-notebook 2026-12-06 (their #302, for #317): `SrpReadRequest.sendingChangesSince: DateTime` (nullable). Set on the read the worker will step next when it logs in for a pass, before it sends queued changes (FN actions, moves, people, households, activity changes, FN edits). Cleared when that read's step starts, or at the end of the pass if no step ran. Null unless pending or running; a running read gets it at the start of each later pass, until that pass's first step (sends between steps inside a pass aren't marked). The app shows "Sending queued changes before the read…" on a pending read with it set, in place of the time waited, and "sending queued changes first" next to a running read's progress.

### People possibly deleted in SRP (#319, owner's Q133, cluster-notebook #310)

- Confirmed with cluster-notebook 2026-12-06: `srpPeopleMissing(cluster: String): [SrpPersonMissing!]!`, Administrator only (empty for anyone else). Each entry: individualId, name, cluster, locality (whose read missed them), place (their Setting or Locality), nucleus (that Setting's home nucleus, or null), reason (`NOT_FOUND_IN_CLUSTER` today), missingSince (the first read that missed them), lastSeenAt (start of the last read that still listed them, nullable), readId, householdSize (null if in no household), householdContact, roles ("role at place"), rosterEntries (a count), hasLogin, refusal (`APP_USER` or null).
- `resolveSrpPersonMissing(individualId: String!, outcome: SrpMissingOutcome!)` returns `{ individualId outcome }`; outcome is `DELETED` or `MOVED_OUT`. Both remove the person here; their activity-list entries stay as names. Administrator is a global role, so it isn't checked per cluster: our route checks the person is on its cluster's list first. Refusals: FORBIDDEN, NOT_MISSING (a newer read found them, or not listed), APP_USER.
- APP_USER blocks both outcomes; it also covers someone the records show making changes here (e.g. setting a caution) without using the app. The app offers "Moved out…" and "Delete…" only when refusal is null.
- Nothing remembers MOVED_OUT. If they move back into a locality we read, the next complete read creates them afresh (same SRP id, new id here) with SRP's details, without roles, notes, cautions, contacts, hides or household membership kept only here. Their roster entries re-link at that activity's next roster read. If someone with the same name is already here, the read holds them as POSSIBLE_DUPLICATE instead.

## Merging two people, confirmed with cluster-notebook 2026-12-06 (their #323 and #325; issue #329, owner's Q134)

Administrators only (`canMergePeople: Boolean!`, a top-level Query field; FORBIDDEN otherwise), both people in one cluster.
`mergePreview(keepId, removeId): MergePreview!` (errors FORBIDDEN, NOT_FOUND) only reads cluster-notebook's database and never
asks SRP; reasons not to merge come back as `blockers`, not errors. It lists:
- **fields**: all eight basic details, in order firstName, familyName, sex, birthdate, address, phones, emails,
  devotionalHost (`field` is PersonDetailsPatch's name), with `keepValue` and `removeValue` in personDetails' shapes
  (address a string, phones and emails lists, birthdate `{date, estimated}`, sex and devotionalHost enum names),
  `suggested` (KEEP or REMOVE), `sentToSrp` and `differs` (their #329: the values compared as given, phones and emails
  as exact lists; a matching one has suggested KEEP). The owner wants every final detail editable, even one that is the
  same for both but wrong;
- **activities**: one row per roster entry of the person removed, newest first, with the `activity`, `studyItemTitle`
  (null for the activity's own roster), role and outcome (MOVE, KEEPER_ALREADY_THERE, BY_HAND);
- **household**: the outcome for the person removed (the keeper always keeps their own household);
- **localData**: counts of what moves to the keeper (cautions count only current ones). The removed person's
  hides are dropped, not moved (owner 2026-12-07, cluster-notebook #361: being hidden is why they are removed);
  `hides` is deprecated, always 0, and not queried;
- **byHand**: things to do by hand in SRP (empty when the person removed isn't in SRP);
- **blockers**: SAME_PERSON (comes alone), NOT_SAME_CLUSTER, BOTH_HAVE_LOGIN, KEEP_NOT_IN_SRP (swap them), MERGE_OPEN,
  CHANGES_WAITING, REMOVE_IS_HOUSEHOLD_CONTACT, INVITATION_PENDING;
- **books** (their #363, Q161): the removed person's own Books and Courses records (`activityType` in srp-client's
  words, `studyItem`, `title`, `role`, `completedDate`), each `copied` to the person kept or with a `byHandReason`.
  Records an activity keeps follow the roster moves and aren't listed. The preview sums them up as "Books and Courses
  records: N will be copied to the person kept; M to do by hand.";
- **records** (their #379, owner's Q158: only a merge sets these): `registration` (values `{registered, date}`, or null
  when not registered) and then `bahaiId` (text), shaped like `fields`. They aren't in PersonDetailsPatch. The merge page
  shows them with the other details and offers only Keep, and Remove when they differ. `startMerge`'s
  `keeperRecords: {registration, bahaiId}` carries the removed person's value where Remove was chosen; a field left out
  keeps the keeper's, and null clears it. The app leaves `keeperRecords` out when both are kept. They are set at the end
  (step KEEPER_RECORDS), after the person removed is deleted in SRP. Refusals REGISTRATION_DATE_REQUIRED and
  REGISTRATION_DATE_WITHOUT_REGISTRATION; if they can't be sent, the merge stops with KEEPER_RECORDS_NOT_SENT and a
  message saying to set them in SRP by hand;
- **token**, handed back to `startMerge`.

`startMerge(keepId, removeId, token, keeper: PersonDetailsPatch): PersonMerge!` is all or nothing. It refuses with STALE
if anything the preview showed has changed, a blocker's code, or updatePersonDetails' codes for the patch. Steps, in order:
KEEPER_DETAILS, ROSTER_MOVE (one per roster entry), HOUSEHOLD, BY_HAND, SRP_DELETE, LOCAL_MOVE. A merge where neither
person is in SRP, or only the keeper is, has only LOCAL_MOVE. FAILED means nothing changed in SRP. PARTLY_DONE means SRP
took at least one step. Both can be retried. WAITING is the wait for by-hand items: the worker checks once by itself, then
only when an Administrator asks (`recheckMerge`). `retryMerge(id)` (their #327) is allowed for FAILED or PARTLY_DONE (NOT_RETRYABLE otherwise). A merge that needs SRP
stays PENDING with code SRP_CANNOT_TAKE_YET until the worker's SRP steps land. `abandonMerge` works in any status but RUNNING and DONE (NOT_ABANDONABLE),
and once SRP has changed it leaves SRP part-way. `PersonMerge` keeps `keepName` and `removeName` from the start.

### Things to do by hand in SRP during a merge (their #333; issue #336)

`PersonMerge.byHandItems` (the preview's MergeByHandItem, plus SRP_STILL_LINKS: SRP's own check before the delete found
the person still linked, its message giving SRP's counts) and `byHandCheckedAt` (null before any check). A merge waiting
by hand is WAITING with code WAITING_FOR_SRP_BY_HAND; the first wait always needs one click, since Books and Courses can't
be seen from here. `recheckMerge(id)` (errors FORBIDDEN, NOT_FOUND, NOT_WAITING_BY_HAND) is the "Done — check again"
button: code WAITING_FOR_SRP while the worker tries the delete (srp-client re-reads first), back to
WAITING_FOR_SRP_BY_HAND with an SRP_STILL_LINKS item if SRP still links the person. A kind not switched on yet holds a
merge at WAITING with SRP_CANNOT_TAKE_YET until the owner's watched first sends. Stop codes: DELETE_NOT_TAKEN,
OUTCOME_UNKNOWN (PARTLY_DONE; retry looks it up first), SRP_REFUSED, HOUSEHOLD_SRP_PROBLEM, a refused MERGE_MOVE's code.
`cancelActivityChange` refuses a MERGE_MOVE with PART_OF_MERGE; `abandonMerge` cancels the merge's unsent moves.

### Activities the merge can't move (their #339; issue #338, owner's Q150 C)

`MergePreview.srpActivities` (status, requestedAt, startedAt, checkedAt, error; null when the removed person isn't in
SRP, and before the first check) and `outOfReach [{type (cc, jyg, sc), locality, items {title role completed startDate
completedDate}}]`: the removed person's activities, as SRP lists them, in localities we don't read. Blockers:
SRP_ACTIVITIES_NOT_CHECKED (no check yet, pending or running; or failed, when calling checkSrpActivities again re-asks at
once) and ACTIVITIES_OUT_OF_REACH (put the person kept on those activities in SRP, then open the preview again). No
check blocker when SRP no longer has the person. The token changes with either, so an old preview is STALE. The owner
(via the coordinator, 2026-12-07) approved asking SRP once when the preview for a pair opens: choosing two people to
merge is a deliberate Administrator act.

## Archiving people, confirmed with cluster-notebook 2026-12-08 (their PR #392, archive part A; issue #348, owner's Q172 and Q174)

The app archives and unarchives from Edit details (`ArchiveField`), for those with `canArchive`, through
`/api/person-archive`.


- `archivePerson(individualId: String!): PersonArchive!` and `unarchivePerson(individualId: String!): PersonArchive!`.
  Allowed for an Administrator or a CSO of the person's cluster (`PersonDetails.canArchive`, which covers both).
  Whether the person can be archived right now comes back only as a refusal.
- `PersonArchive { id individualId action: ARCHIVE|UNARCHIVE status: PENDING|RUNNING|WAITING|DONE|FAILED|ABANDONED code
  message requestedAt finishedAt requestedBy: PersonSummary steps { kind done error } }`. For someone not in SRP it
  is DONE at once, with no steps. Someone in SRP is refused with `IN_SRP_NOT_YET` until part C, which runs the SRP
  steps in the worker.
- Refusals: FORBIDDEN (also a CSO archiving someone with a role the CSO couldn't end), NOT_FOUND, ALREADY_ARCHIVED,
  NOT_ARCHIVED, IN_SRP_NOT_YET, MAY_BE_IN_SRP, ON_ITS_WAY_TO_SRP, MERGE_OPEN, ARCHIVE_OPEN, CONTACT_MUST_STAY (make someone
  else the contact first with `setHouseholdContact`), SELF_LOCKOUT (archiving yourself), CLERK_NOT_CONFIGURED. The app
  words them in `ARCHIVE_MESSAGES` (`web/src/lib/archive.ts`).
- Their #396 (owner's Q174): archivePerson ends every current role and removes access in the same call (accounts
  disabled, pending invitations revoked, login deleted in Clerk); HAS_LOGIN is gone. If Clerk keeps the login the
  archive still stands: DONE with code LOGIN_NOT_DELETED, which the app explains. unarchivePerson restores nothing
  (household, roles, access). grantRole and inviteIndividual refuse an archived person with PERSON_ARCHIVED.
- `includeArchived: Boolean = false` on findPeople and searchPeople (their #396); an archived result has
  `individual.archivedAt` set. findPeople ignores it, per person, for anyone not an Administrator or CSO of that
  person's cluster; searchPeople always honours it. The app shows the box only to those.
- New contact first (issue #352), confirmed with cluster-notebook 2026-12-08: the picker reads `PersonSummary.household
  { id contact { id } members { … } }` on `personDetails.individual` and on peopleNotInSrp's `individual` (hidden people
  already have it). `/api/person-archive` then calls `setHouseholdContact` itself before `archivePerson`. Its rule is
  moving the person: an Administrator always; otherwise WRITE on their home nucleus or, with none, on any live nucleus in
  their cluster, so a CSO of the person's cluster passes. Refusals: NOT_A_MEMBER, HOUSEHOLD_NOT_FOUND, FORBIDDEN.
- `PersonDetails` adds `archivedAt`, `archivedIn: HERE|SRP`, `canArchive: Boolean!` and `archive: PersonArchive` (the
  open or latest request; null without canArchive). `archivedAt` is also on `PersonSummary` and `Individual`.
- `archivedPeople` was removed in their #396; archived people are found through search with `includeArchived`.
- Left out on their side for everyone: the nucleus People card, people counts, households lists, findPeople (Home
  search and the merge picker), the cluster `individuals` search, the address search, and the admin searchPeople,
  peopleNotInSrp, hiddenPeople and missing-from-SRP lists. Kept and marked with `archivedAt`: activity rosters and their
  study items, space records, the change log, and nucleus worker and role lists (roles stay until Q174).
- Marked where they stay (issue #354), confirmed with cluster-notebook 2026-12-08: `RosterPerson.archivedAt` (their #398) on
  activity rosters and study items' rosters, listed by name to anyone who may see the roster; `PersonSummary.archivedAt` on `ParticipationRecord.people` and `SpacePerson.individual` (listed to anyone
  who may read the space) and on `LogEntry.actor`. The app shows an "Archived" tag on rosters and a space's people, and
  "(archived)" after the name in record lines and the log.
- Only an Administrator or CSO of their cluster can read an archived person; for anyone else `personDetails` is null.

### Archiving people who are in SRP, confirmed with cluster-notebook 2026-12-11 (their #402 and #406; our issue #362)

- For someone in SRP, or archived in SRP, archivePerson / unarchivePerson return a PENDING request that the worker
  carries out. `canArchive` (on `PersonDetails` and on hiddenPeople's `HiddenPerson`) is false for them while archiving
  in SRP is switched off (their #404 switches it on), so the app shows nothing that could only be refused.
- `archiveEffects: ArchiveEffects { household: Boolean! roles: Int! login: Boolean! openActivities: Int! }` on
  `PersonDetails` and `HiddenPerson`: what archiving them would do now (in a household of more than one; roles held
  anywhere; an enabled account or a pending invitation; open activities they'd be marked not current on, counting any
  facilitator entry). Null for callers without canArchive and for someone already archived. The confirm lists only what
  applies.
- `HiddenPerson` also gets `canArchive` and `archive` (the open request, else the latest), under the same rules.
- Archive does these at once, before the request runs: they leave their household, every role ends, and access is
  removed (account disabled, login deleted, invitations revoked). `PersonArchive.effects` records what it did (measured
  before anything changed; null for unarchive and for someone not in SRP). Unarchive changes nothing at once.
- Steps, in order: archive HERE (done when filed), EDITS (their changes still waiting for SRP go first), HOUSEHOLD (SRP
  takes the household change), ARCHIVE (in SRP), LOCAL (here, and marked not current on activities that haven't
  ended; completed grades, books and ended activities stay); unarchive UNARCHIVE, LOCAL. The current step is the first not
  done; while it waits, `message` says why (codes WAITING_FOR_SRP, SRP_CANNOT_TAKE_YET). A step's `error` is set only on
  a stop.
- `archivedAt` changes only when the request is DONE (rarely a little earlier, from a read of their locality). They stay
  in lists, rosters and search until then; their roles have already ended. No list shows that a request is open.
- Stops are FAILED, never PARTLY_DONE: HOUSEHOLD_SRP_PROBLEM, IN_HOUSEHOLD, IN_SRP_HOUSEHOLD, NOT_FOUND_IN_SRP,
  NOT_IN_SRP, NO_LOCALITY, OUTCOME_UNKNOWN (ask again), SRP_REFUSED, ERROR. `message` is written to be shown, except
  after SRP_REFUSED and ERROR (technical detail), where the app shows a general line. Nothing sets ABANDONED.
- There is no retry mutation: calling archivePerson / unarchivePerson again files a new request. Steps already done
  are no-ops the second time, and asking SRP again is safe. The app offers Try again and no Stop.
- LOGIN_NOT_DELETED is kept on the DONE request for someone in SRP.

### A person's saved activities on PersonDetails, confirmed with cluster-notebook 2026-12-12 (our issue #367)

- `PersonDetails.participation: [Participation!]!` is built by the same code as `NucleusPerson.participation`: the
  same entries, order and `rostersReadAt`. It is every saved roster entry of the person, the same with or without
  `nucleusId`, and `[]` when they have none, never null.
- Who sees it is decided by `personDetails` itself, which is stricter than nucleus people. With a nucleus, the caller
  must be allowed People-card details there. Without one (Home search), the caller must be an Administrator or CSO of a
  cluster the person is in, or allowed People-card details at one of the person's nuclei. Otherwise `personDetails` is
  null. So the popup never shows an activity the caller couldn't already see on a People card.
- The person popup (Home search, Admin > Items > Tags to fix) uses the People card's ActivitiesSection with it.

### Merging away someone archived in SRP, confirmed with cluster-notebook 2026-12-11 (their #408 and #412; our issue #364)

- Once archiving in SRP is on (their #404), the person removed may be archived in SRP. The merge's first step is then
  UNARCHIVE, which the worker plans after startMerge. Someone archived only here is still refused PERSON_ARCHIVED (unarchive
  them first; that happens at once). The person kept may never be archived. While #404 is off, every archived person is
  refused.
- `Query.archivingInSrpOn: Boolean!` (anyone signed in). The merge page offers "Include archived" on the Remove side only
  while it is on. The merge page is for Administrators only, the only callers who may merge.
- `PersonSummary.archivedIn: ArchivedIn`, readable wherever `archivedAt` is. `searchPeople(includeArchived: true)` returns
  the cluster's archived people to Administrators and CSOs of the cluster. `/api/admin/people?archived=1` keeps only
  those archived in SRP.
- `MergePreview.unarchivesFirst: Boolean!`: true only when SRP has the person removed, they are archived, and archiving in
  SRP is on (the same rule that lifts PERSON_ARCHIVED). The preview then says they'll be unarchived in SRP first.
- `mergePreview` and `startMerge` refuse an archived person (`PERSON_ARCHIVED`) or one with an open archive
  (`ARCHIVE_OPEN`).

## Person actions, confirmed with cluster-notebook 2026-12-12 (their #431 and #433; our issues #391, #393, owner's Q191)

- `PersonDetails.canMove: Boolean`: the caller may move this person somewhere; each destination is still checked.
- `PersonDetails.hideAt` / `unhideAt: [NucleusRef!]!`: the nuclei where the caller may hide or unhide them.
- `PersonDetails.deleteRefusal: String`: null when Delete is allowed now.
- `updatePersonDetails(individualId, nucleusId?, patch, moveTo: String)`: `moveTo` is a `Location.id`. The details
  and the move (the whole household) save together, all or nothing. Refusals: `LOCATION_NOT_FOUND`, `NOT_A_PLACE`,
  `OTHER_CLUSTER`, `FORBIDDEN`, plus the save's own. The app sends the chosen nucleus's own place.
- `suggestNucleusForAddress(individualId, address): { nucleus { id name } source building street }`: from what
  cluster-notebook holds only, no outside geocoding. It tries a recorded location, then people at the same building,
  then the same street, and answers only when they are all at one nucleus. Only people whose addresses the caller may
  edit count. Null when it can't tell; `FORBIDDEN` unless the caller may edit the person.
- `PersonDetails.hides: [PersonHideAt!]!` (their #435): `{ nucleus { id name } hiddenAt hiddenBy reason }`, one for each open
  hide the caller could see on that nucleus's People card. These are the nuclei of `unhideAt`.
- `PersonDetails.rolesAt: [NucleusRoles!]!` (their #435): `{ nucleus { id name } roles changeable }`, one for each live
  nucleus where they hold a current role the caller may read, ordered by name. `roles` is never empty. `changeable`
  lists the ones the caller may assign or end. A nucleus that isn't listed holds no role of theirs.
- `Participation.activityStartDate: Date` (their #437): when the activity itself started, whatever the study item.
  It stays separate from `startDate`, which is the study item's own date (null when SRP gives none). Null only when
  the activity has no start date. The Full list and the course chips show it as "class started …" (group, study circle
  by type) when the item has no date. `SrpActivityEntry.activityStartDate` is the same, and is null when `activityId` is null.

## Add person, confirmed with cluster-notebook 2026-12-12 (the coordinator's brief; our issue below)

- `newPersonTemplate(cluster: String!): PersonDetails!`: the form for someone not made yet. `individual.id` is "",
  every value is empty, `inSrp` is false, `homeNucleus` and `srp` are null, and `fieldSync` and participation are empty.
  `canEdit` and `canEditContacts` are true. `items` are the definitions the caller may set in that cluster.
  `canEditCaution` follows that cluster's rule. `canMove` says whether they may place the person in the cluster.
  FORBIDDEN unless the caller may create an individual there; NOT_FOUND for an unknown cluster.
- `createPerson(cluster: String!, patch: PersonDetailsPatch!, moveTo: String): PersonDetails!`: all or nothing. Without
  `moveTo` they're placed at the cluster; with it, the place gets the same check as moveIndividuals. Refusals:
  FIRST_NAME_REQUIRED, FORBIDDEN, NOT_FOUND, OTHER_CLUSTER, LOCATION_NOT_FOUND, NOT_A_PLACE, plus the patch's own codes.
  Kept here only: nothing is created in, sent to or queued for SRP.
- `suggestNucleusForAddress(individualId: String, cluster: String, address: String!)`: exactly one of the two (else
  BAD_INPUT). With `cluster`, FORBIDDEN unless the caller may create a person there.
- `Cluster.myPermissions.createableEntityTypes` containing "individual" is the same can_create check createPerson
  enforces. It decides whether Home's "+ Add" offers Person….

## Notes on people, confirmed with cluster-notebook 2026-12-12 (their #443; owner's Q194)

- `PersonDetails.noteCount: Int!` counts the notes this caller may see. `PersonDetails.canAddNote: Boolean!` is
  can_edit_person, and it is true on newPersonTemplate.
- `personNotes(individualId, nucleusId = null, limit = 10, before = null): { notes, more }`: newest first. `before` is
  the id of the oldest note already shown, and limit is 1–50. nucleusId follows personDetails' visibility path. Null
  when the caller may not see the person.
  - `PersonNote { id, createdAt, text, author: PersonSummary (null only when there's no one to name), byApp, kind,
    canDelete }`.
  - `kind` is null for a typed note, else CREATED | MOVED | ROLE_GIVEN | ROLE_ENDED | HIDDEN | UNHIDDEN | ARCHIVED |
    UNARCHIVED | MERGED.
  - Only the notes the caller may see: a hide's notes only to those who may see the hide, a role's only to those who
    may read its nucleus or place.
- `addPersonNote(individualId, text): PersonNote!`: FORBIDDEN unless canAddNote; NOT_FOUND; NOTE_EMPTY;
  NOTE_TOO_LONG over 2000 characters. Stored as typed, trimmed at both ends, with line breaks kept.
- `deletePersonNote(noteId): Boolean!`: for good. NOT_FOUND; FORBIDDEN unless canDelete. Authors may delete their own
  typed notes, and an Administrator any note. Only Administrators may delete the app's notes.
- Plain text, never HTML.
- Part 2 (the app's own notes, and createPerson's `note`) follows.

## Add person everywhere (Q195)

- Q195 (2026-12-12): the app no longer calls `createIndividual`. Everyone is made with `createPerson`, through the one
  Add person form (Home, PersonSearch, the role lists, Manage access, classes/groups/study circles, Admin Roles and
  Invite). For a class, group or study circle, `moveTo` may be a locality's Location.id (offered under the
  neighborhoods, as the old form allowed).
- Part 2 (their #445, live as d6fd093): `createPerson(…, note: String)` saves their first note in the same call (blank
  means none; NOTE_TOO_LONG over 2000), followed by the app's "Added.". The app writes its own notes (byApp, kind) on
  create, move, role given or ended, hide or unhide, archive or unarchive, and merge. Roles are named by the app's
  labels (Member, Promoting, Helping Others, Accompanying, Contact, ATC, ATC collaborator, CIC, CIC collaborator, LSA,
  ABM assistant); any other role keeps its key.

## Admin → Roles list, confirmed with cluster-notebook 2026-12-12 (their #447)

- `adminPeopleList(clusterName, search = "", role, noRole = false, placeId, limit = 50 (1–200), after)`: returns
  `{ people: [AdminListPerson], total, next, hiddenByFilters, roleKeys }`.
  - Sorted by family name, then first name. Archived people are left out. Same rights as searchPeople.
  - `role` and `noRole` together give BAD_INPUT.
  - With a role, it matches people holding that role at `placeId` or below. Without one, people living there or
    below, or holding any role there.
  - `placeId` is any adminPlaces id (cluster, locality, setting, nucleus; a nucleus covers its own setting and nested
    nuclei). A place outside the cluster is NOT_FOUND.
  - `total`: all that match. `next`: the cursor for the next page. `hiddenByFilters`: people who match the name but
    whom the filters leave out.
  - `roleKeys`: the roles held in the cluster that the caller may see, sorted.
  - NOT_FOUND for an unknown `after` (the app then reads the first page again), or an unknown cluster.
- Admin → Roles (owner 2026-12-14; cluster-notebook #475, live as 6d22b35). Optional arguments, combined with the others;
  total, paging and hiddenByFilters follow them:
  - `involved: Boolean`: people with a current role in the cluster, an account (enabled or removed), or an invitation of
    any status there, including someone living elsewhere who is only invited to a place in the cluster (placePath is
    their own place, roles empty). Every person from `accounts` and `invitations` has a row, except archived people.
  - `accountState: HAS_ACCOUNT | INVITED | NO_ACCOUNT`: an enabled account; none, with a pending unexpired invitation;
    neither. Every person is in exactly one.
  - `search` also matches login and invitation emails, ignoring case. A non-blank search also finds the invited-only.
  - The app sends `involved` only while the search is blank.
- `AdminListPerson { individual, placePath, roles: [RoleHolding] }`. A role's `entity` is null only for Administrator.
  The rows don't carry AdminPerson's other fields, so the list stays a fixed number of queries.
- One "Added: <text>" note (their #449, live as 5975882; owner 2026-12-13):
  - createPerson(…, note) writes one note, "Added: <note>". With no note, or a blank one, it is "Added.".
  - `addPersonNote(…, fillAddedNote: Boolean)` turns the caller's own plain "Added." into "Added: <text>" (same id,
    kind CREATED). Otherwise it adds an ordinary note. Only the note's author can fill it in, with no time limit.
  - `PersonNote.hasUserText: Boolean!` is true for typed notes and "Added: …" notes, and false for a plain "Added."
    and the other app notes. The app shows the false ones in grey.
- Q197 (owner, 2026-12-13): "How do you know them?" is asked only by the popup after Save (fillAddedNote). The app no
  longer sends createPerson's `note`.
- Q201 (confirmed 2026-12-13, cluster-notebook #469): a nucleus's `myPermissions.createableEntityTypes` has
  `"individual"` where the user may add a person into it: every nucleus for a cluster-level creator, and for a role
  that allows it, the role's nucleus and every one under it. It means "in scope"; only a Neighborhood is a place.
  The app reads it with `nuclei { name nucleusType cluster { name } myPermissions { createableEntityTypes } }` and
  offers Add person on such a nucleus, with only those Neighborhoods to choose from and a place required.

## Add to SRP from Admin → People not in SRP, confirmed with cluster-notebook 2026-12-14 (their #478)

- `adminPerson(individualId)`: FORBIDDEN unless the caller administers the person's cluster; null for an unknown id.
  Read for one person, on the tap: `srpSendPeople` (who a send would include now: the person alone, or everyone in their
  household not in SRP, contact first; empty once in SRP) and `srpSendBlockers` (one entry per problem per person:
  `code`, `message`, `person`, `people`). Several queries each, so never on a list.
- Blocker codes: MISSING_FIRST_NAME, MISSING_FAMILY_NAME, MISSING_SEX (F or M), MISSING_BIRTHDATE (an estimated one
  will do), MISSING_LOCALITY (`people` = the contact when it's the contact's place; moving into a locality or any
  neighbourhood fixes it), POSSIBLE_DUPLICATE (`people` = the person in SRP), CONTACT_HAS_NO_ADDRESS (`people` = the
  contact), HOUSEHOLD_PROBLEM. Any blocker: nobody is sent.
- `AdminPerson.srpSend`: the latest request that includes them (null if none): `id status code message requestedAt
  requestedBy finishedAt people { individual status atContact code message reason lookupsLeft settledBy mismatchedFields }`.
  Request status WAITING, SENDING, CREATED, STOPPED, OUTCOME_UNKNOWN, CANCELLED; per person WAITING, SENDING,
  CREATED, REFUSED, NOT_SENT, OUTCOME_UNKNOWN, NOT_CREATED, CANCELLED. OUTCOME_UNKNOWN with `lookupsLeft: false`:
  an Administrator settles it.
- `reason` (confirmed 2026-12-18, their #497): on REFUSED, SRP's own words with no wrapper, id or code; null when SRP
  gave none, when it was refused before anything was sent (a blocker code, OUTSIDE_WRITABLE_SCOPE, …), and for every
  other status. `message` stays the raw text. SRP's words may name the person: show them, never log or keep them.
- Mutations, each by `individualId`, returning the request: `sendPersonToSrp` (one request for the whole household;
  refusals NOT_FOUND, FORBIDDEN, ALREADY_IN_SRP, ALREADY_ASKED, PERSON_ARCHIVED, MERGE_OPEN, ARCHIVE_OPEN,
  NOT_YET_AVAILABLE, or the first blocker's code; after STOPPED it sends whoever is still not in SRP),
  `cancelSendPersonToSrp` (only while WAITING, else NOT_WAITING), `settleSendPersonToSrp(notCreated: true)`
  (Administrator, per person; NOT_UNKNOWN, POSSIBLE_DUPLICATE, FORBIDDEN, BAD_INPUT). While a request is open the
  household mutations are refused with SEND_OPEN.
- The gate at first: only an Administrator, and one household per cluster until the owner has checked the first in
  SRP; anything else is NOT_YET_AVAILABLE.
- `peopleNotInSrp` keeps listing someone while WAITING, SENDING or OUTCOME_UNKNOWN (srpStatus SCHEDULED, with
  ON_ITS_WAY_TO_SRP or MAY_BE_IN_SRP), and drops them once linked. NOT_GOING after a refusal, stop or cancel.
- Middle names go to SRP joined to the first name (owner).

## Reads of SRP for every locality, confirmed with cluster-notebook 2026-12-18 (their #499 and #500, for #468)

Administrators only: anyone else gets an empty list, and FORBIDDEN on the mutations.

- `srpReadLocalities(cluster)`: every locality held. `readable` (a read may be asked for), `firstReadDone`
  (neighbourhoods, people and activities have each been read), `handMadePlaces` (not empty: every read is refused, a
  count is not), `openRequest` (pending, running or paused; check its `kind`), `lastCount { requestId
  focusNeighbourhoods (names) people untaggedPeople childrensClasses juniorYouthGroups studyCircles }`.
- `requestSrpRead(cluster, locality, what)`: EVERYTHING, NEIGHBOURHOODS, NEIGHBOURHOODS_AND_PEOPLE, ACTIVITIES (with rosters),
  ROSTERS. New refusals: EARLIER_PART_NEVER_READ (ACTIVITIES needs neighbourhoods and people read before; ROSTERS needs
  activities too) and HAND_MADE_PLACES. `fullRosters` is false for every choice but EVERYTHING: rosters of activities SRP
  shows as modified since the last roster read, or all of a type never read there. The schedule does a full one weekly.
  EVERYTHING sends `fullRosters: true` (#551; confirmed with cluster-notebook 2026-12-22, signature unchanged): administrators read "Everything" as a full read.
- `requestSrpCount(cluster, locality)`: writes nothing; any locality held. The result is that locality's `lastCount`.
- `requestSrpLocalities(cluster)`: a read of the cluster itself. Brings in the localities SRP lists that aren't held, and
  updates what changed. Refusals: FORBIDDEN, READ_OPEN (one is open for that cluster; an open locality read doesn't
  refuse it). It can pause, like a read. Each of the three takes the cluster by name, and one the worker doesn't serve
  is CLUSTER_NOT_SERVED.
- `SrpReadRequest` gains `kind` (READ, COUNT, LOCALITY_IMPORT for a read of the cluster, SCOPED; a count or import has
  no `parts`, and an import's `locality` is a label), `what` (null unless a READ whose parts are one of the choices) and
  `clusterRead { added updated clusterUpdated notInSrp skipped }` (null until a read of the cluster is done; names of
  localities; `skipped`: left alone for a person to
  look at, e.g. a name clash).
- `lastReads` has no row for a locality never asked for, and an import's row has a label as its locality: the app uses
  it only for the last-read line, by name, and `openRequest` for anything open.
- All localities: one `requestSrpRead` per locality, in order; no bulk call. The app leaves out those with an open
  request or hand-made places. First reads no longer pause for a person (owner 2026-12-18).
  Since #554 a read of all localities is one cluster read (see "Reading every locality of a cluster"); a count still goes one by one.

## Two birthdates in SRP, confirmed with cluster-notebook 2026-12-19 (their #515 and #518, for #486)

- `BIRTHDATE_MISMATCH`: SRP holds two different birthdates for a person and saves nothing else of theirs until it is
  entered again. Nothing was sent, and it is not retried by itself. Seen on `fieldSync` (REFUSED, the field back to SRP's
  value), `placeSync` (refused, the move undone), `Household.srpProblem` (kept but held; which member isn't known) and a
  merge (FAILED; its message says which of the two when known).
- `placeSync.birthdatePerson`: whose birthdate to enter. In a household that is the contact, perhaps not the person moved.
  Null when the caller may not read them.
- The correction is `birthdate` or `estimatedBirthYear` in the patch, even unchanged; alone or with the edit to make again.
  It is harmless for someone without the problem. BIRTHDATE is ON_ITS_WAY, then its row goes; the old REFUSED on another
  field stays until that field is edited again. After a household or merge: `retryHouseholdSrp`, `retryMerge`.
- `BIRTHDATE_DISPLAY_MISSING` (household only): SRP shows no birthdate for a member not linked here. Entered in SRP.
- People a read left out for this are in `srpLeftOut` (below).

## Leaving a household SRP hasn't taken, confirmed with cluster-notebook 2026-12-19 (their #519, for #489)

- `LeavingHousehold { individual status code householdContact }`: someone left a household here and SRP doesn't have that
  yet. `WAITING`, or `REFUSED` with `srpProblem`'s codes; null once SRP has it, they join another household or are put back.
- `PersonDetails.leavingHousehold` and `NucleusPerson.leavingHousehold` (the one who left); `Household.leaving` (the family
  they left, while it exists; those the caller may read).
- `householdContact` is the contact in SRP: null when it is the person themselves or the caller may not read them.
- `retryLeftHouseholdSrp(individualId)`: same permission as taking them out; null when nothing is waiting. Ours wins over a
  conflict. SRP takes a household as a whole, so anything else refused for it is sent too; `retryHouseholdSrp` on the
  family likewise sends the leaving (checked with the stand-in SRP).

## Records SRP reads left out, confirmed with cluster-notebook 2026-12-19 (their #520, for #488; owner's Q226)

- `srpLeftOut(cluster, locality)`: `id cluster locality kind name neighbourhood startDate code reason possibleDuplicate
  alike firstSeenAt lastSeenAt`, only those still left out, sorted by locality, kind, name. An Administrator: every
  cluster; a CSO: the clusters they serve; anyone else: empty.
- `name` is null for an activity. `reason` is a full sentence that depends only on `code`. `alike`: how many records in SRP
  look the same, shown as one entry. `possibleDuplicate`: the person here with the same name.
- `possible_duplicate` now only means someone here of that name is still being sent to SRP, or the outcome is unknown (their
  #524); a read brings anyone else of the same name in, and the pair is on `possibleDuplicates` (below).
- `SrpReadRequest.parts[].leftOut`: records that part left out, each once, look-alikes counted separately (so add up `alike`
  to compare). Null for the rosters part and for reads made before this: unknown, not 0. `refused` can count one twice.

## Possible duplicates, confirmed with cluster-notebook 2026-12-19 (their #524, for #498)

- `possibleDuplicates(cluster)`: `here` (not linked to SRP, usually added by hand), `inSrp` (SRP gave us them), `sameBirthdate`
  (null when either has none; only the year counts when either is estimated), `addedAt` (when `inSrp` was added here, or
  null). Sorted by name; no id for a pair, and one person can be in several. An Administrator: every pair; a CSO: those with
  both people in a cluster they serve; anyone else: empty. The app shows the card to Administrators only, who alone can merge.
- Merge with keepId = `inSrp.id`, removeId = `here.id`; the other way round is refused (KEEP_NOT_IN_SRP). The pair leaves the
  list once merged. There is no "not the same person" yet.
- POSSIBLE_DUPLICATE (send blockers, `sendPersonToSrp`, `Household.srpWaitingReason`) covers these pairs too, so birthdates may
  differ: our wording says "the same name" only.

## A locality's or cluster's page, confirmed with cluster-notebook 2026-12-19 (their #535, for #493)

- `place(id)`: null when unknown, archived, not a cluster or locality, or the caller may not open it. Opening is its own rule by role and place, not `canRead`. Ids are unique across clusters, localities, settings and nuclei, so the app's address is `/?place=<id>`.
- `population` and `households` are only ever our own values, each with its source; SRP's population is `clusterSrp.totalPopulation`, shown, marked as SRP's, when ours is null.
- `nuclei`: on a locality, those whose own place is in it; on a cluster, only those at the cluster itself. `localities` (cluster only) carries `nucleiCount`. Whoever may open a place can read every nucleus in it.
- `roles`: a role nobody holds is left out; a locality's abm-assistant can come twice, held at it and at its cluster (`heldAt`). `roleId` is what endRole takes.
- `clusterSrp` and `localitySrp` are null until "Update cluster and locality details" has run for the place; every value in them but `readAt` can be null. `milestonePassed` is SRP's text, shown as it is. `homesVisited` is a count of homes by its name, not checked against SRP's screen. SRP's size unit isn't read.
- `localitySrp { electoralUnit county state localityCode }` (the last three: their #560; issue #528): text, null when SRP gives none or the list of localities hasn't been read since. Read only: SRP locks them for our account.
- Don't use `canWrite` for editing a place's own fields; that gets its own flag (their #537).
- `counts(side, registered)` (for #494): with neither argument, all six combinations; pick a row by `side` and `registered`, not by position. Read apart from the page, as it takes longer (about 0.4 s for the cluster). People whose registration isn't known are in ALL only, so the other two needn't add up to it. `activitiesRunning` and `activitiesFinished` don't change with `registered`.
- ABM: given by an Administrator only, at the cluster only, with the role string `ABM`. A locality's `roles` lists its cluster's ABMs. `Cluster.auxiliaryBoardMembers` is the names of those holding our role, not SRP's text (an earlier entry, "auxBoard", says otherwise; this is the correction); SRP's own list is `clusterSrp.auxiliaryBoardMembers`.
- `openablePlaces`: what Home offers to open; use it, never `canRead` (#495).
- Lists, confirmed 2026-12-19 (their #536, for #495): `people`, `families` and `activities` on `place(id)`, each with `offset` and `limit` (at most 100) and a `total` that equals `counts` for the same filters.
  - `people`: `nucleus` is where they live, else a nucleus of the place where they hold a role, else null. `canOpenDetails` says whether `personDetails` (without a nucleus) answers for them: never for an ABM or ABM-Assistant, for some people only for an LSA. Rows without it aren't tappable.
  - `families`: a matching family comes with every member the caller may read; `size` can be larger. People in no household aren't listed. `openableMemberIds` (their #545) are the members that can be opened, by the same rule as `canOpenDetails`.
  - `activities(side, finished)`: running or finished, newest start first; doesn't follow `registered`. With no `nucleusId` it has no nucleus, and `placeName` is where SRP holds it.

## Giving the ABM and ABM Assistant on a place's page (#496)

- `Place.roles` says where each is held (`heldAt`) and each holder's `roleId`, for `endRole`. `assignableRolesAt(entityId)` says what the user may give: the role "ABM" is asked of, and given at, the cluster, from a locality's page too; "abm-assistant" at the place itself.
- People are searched with `individuals(placeId: cluster)`, as for a place's gatherings, since an ABM or assistant often lives elsewhere in the cluster.

## A locality's Assembly, agreed with cluster-notebook 2026-12-19 (their #537; issue #496)

- `Place.assembly { canEdit members { individual canOpenDetails offices { office title } } }`, null for a cluster. Ours only, never sent to SRP. Members come with the four offices first, then by family name.
- `office` is CHAIR, VICE_CHAIR, SECRETARY or TREASURER, or null with the Assembly's own wording in `title` (at most 100 characters, 10 offices a person).
- From SRP (their #562, agreed 2026-12-20; issues #534 and #535): membership and office follow each person's `#LSA-X;` comment tag, and an edit here sends that one tag. Replaces "ours only" above.
  - `AssemblyOffice` gains ASSISTANT_SECRETARY. `setAssemblyMember` takes at most one of the five, plus any number in the Assembly's own words; more is refused with code `ONE_OFFICE` in extensions. Also refused: `SRP_TAG_UNCLEAR` (an #LSA- tag with unknown letters, or two offices, in their SRP comment) and `COMMENT_TOO_LONG`. A freely worded office is written as M and still answers `{ office: null, title }`.
  - `AssemblyMember.sync { status code requestedAt }`, null when SRP has the tag and nothing waits. ON_ITS_WAY, NOT_SENT (NOT_IN_SRP, OTHER_LOCALITY: not the person's own locality, NO_TAG: no tag in SRP and no edit since, TAG_DIFFERS: SRP's tag says something else and no edit since; `requestedAt` null), REFUSED and FAILED (the person comment save's codes), CONFLICT.
  - A removed member leaves the list at once; if SRP refuses the removal, they come back with `sync` REFUSED.
- `assembly { email phone }` and `updateAssembly` are deprecated (their #550): the contact is on the place, see below. `setAssemblyMember(placeId, individualId, offices)` gives the LSA role if needed; a list replaces their offices, left out keeps them. `removeAssemblyMember(placeId, individualId)` ends the role and its offices. Each returns the whole `assembly`.
- Codes: OFFICE_TAKEN (one of the four is held by someone else), NOT_FOUND (a person the caller may not read), BAD_INPUT (a bad title). Anyone may take themselves off, the last member too.

## A locality's organization and contact, agreed with cluster-notebook 2026-12-20 (their #550; issue #519)

- On `place(id)`, null or false for a cluster: `organization` (ASSEMBLY, REGISTERED_GROUP, NONE; null is not chosen), `contactEmail`, `contactPhone`, each with a `...Source` of ENTERED or SRP (null with no value).
- `canEditOrganization` and `canEditContact` say who may change them: an Assembly's member may change the contact, not the organization. Go by these, never by role.
- Changed with `updatePlace(id, input)`. Left out is unchanged; null clears ours: SRP's organization then shows again, while a contact is cleared in SRP too, so use the answer. Rights are checked per field, and nothing is saved if one is refused (FORBIDDEN). BAD_INPUT: a malformed email, an email over 200 characters or a phone over 50.
- Sent to SRP (their #556; issue #524): `contactEmailSync` and `contactPhoneSync { status code requestedAt }`, null with nothing to report. The value stays ours (ENTERED) until SRP has it, then shows as SRP's.
  - ON_ITS_WAY. NOT_SENT: entered before this existed, or OUTSIDE_WRITABLE_SCOPE (`requestedAt` null). CONFLICT: the value is already SRP's.
  - REFUSED: CUSTOM_FIELDS, LATIN_NAME, NO_ELECTORAL_UNIT, COMMENTS_LAYOUT, OUTSIDE_WRITABLE_SCOPE, NOT_IN_SRP_RECORDS, or SRP's own as SRP_<code>. Ours is kept; a refused clear shows SRP's value again.
  - FAILED: OUTCOME_UNKNOWN and SAVE_CHANGED_OTHER_FIELDS may be, or are, in SRP; any other is not.
  - The same value saved again is sent again after NOT_SENT, REFUSED or FAILED. Send only the field the user changed: an unchanged one in the patch would go too.
  - BAD_INPUT also for a phone with fewer than 7 digits, `#` or `;`; its message is written to be shown. A phone's spaces become dashes.
- Another organization than an Assembly removes nobody: its members keep the LSA role, and we only hide the card.

## Gatherings at a place, and editing it, agreed with cluster-notebook 2026-12-19 (their #537; issue #496)

- `Place.participationSpaces(includeArchived)` gives the same `ParticipationSpace` as a nucleus; `createParticipationSpace` takes `placeId` instead of `nucleusId`. The other space and record calls go by the space's or record's id.
- `ParticipationSpace.required`: a locality's Nineteen Day Feast and Holy Days. They can't be archived or change kind (REQUIRED_SPACE).
- `Place.canEditSpaces` says who may add and record there, and `Place.canEditFields` who may edit the three fields below. Go by these, never by role.
- `Place.feastAverage` (3 months) and `holyDayAverage` (12 months): decimals, null when nothing is recorded. Read with the counts, since a new record changes them.
- `updatePlace(id, input { population households narrative })` returns the place; left out is unchanged, null clears, a negative number is BAD_INPUT. Ours only, never sent to SRP.
- `individuals(placeId:)`: everyone in the place's cluster, by name and place only, for whoever may record gatherings there (owner, Q236); empty for anyone else. A record at a place takes anyone it lists (else INDIVIDUAL_NOT_FOUND).
- `individuals(placeId:, forCircle: Boolean)` (cluster-notebook #639, as relayed 2026-12-25; not yet live): with `forCircle: true`, `ageCategory` comes back too, only for someone the caller may start a circle with there or change who is on one. Without it, every caller gets name and place only, as the owner decided for the gathering search. The activity screens' search sends it (#593); the gathering picker does not. An unknown argument is an error, so the app sends it only once #639 is live.

## A place's People, Families and Activities cards, agreed with cluster-notebook 2026-12-20 (their #564; issue #538)

- `people` and `families` on `place(id)` take `filter` and `ageCategory`. `filter` is `ALL`, `RESIDENT`, or one of the nucleus People card's keys (`promoter`, `devotional-host`, `educational`, `participating`, `facilitating`, `protagonist`, `accompanier`, `contact`). For families it means "a member who …". On a cluster, Resident means living anywhere in the cluster (owner, via the coordinator). Places have no sort by address for people.
- A people row's `individual.household { id size contact { … } }` is loaded once for the whole list. People in no household aren't families of one: the family picker takes them from `people` (`household` null).
- `Household.canChange`: this caller may change the family here. That needs every member in no nucleus; a family at a nucleus is changed from that nucleus. `Place.canStartFamily`: an Administrator, or whoever may edit any nucleus in the place's cluster (the same check). From a place's page the household mutations are sent without a nucleus. cluster-notebook checks each person (the move check), and refuses with FORBIDDEN.
- `Place.canAddPerson`: `createPerson(clusterId, moveTo: <locality>)` puts the new person in that locality, in no nucleus. Each person's edits go by `personDetails.canEdit`. An LSA edits basic details in its own locality (`canEditContacts` false); an LSA's create or update carrying contacts or items is FORBIDDEN.
- `Place.activityTotals(side)`: ActivityTotals without `byNucleus`, all SRP's. `activities(activityType, side, finished, offset, limit)` lists them a page at a time. `activity(id)` and its changes work at any place.
- `Place.canEditActivities` (Administrators and CSOs) gates "+ New" and every change from a place's page. `Place.activityPeopleNotInSrpAllowed` is as on a nucleus. `Place.pendingActivityCreates` is the nucleus's `[ActivityChange]` with Undo and Dismiss; a cluster's lists all its localities'.
- `createActivity` takes exactly one of `nucleusId` and `placeId` (a locality; a cluster is NOT_A_LOCALITY). A missing value and null both mean "not given". `ActivityChange.placeId` says where a create was made.

## One People and one Families card for a nucleus and a place, confirmed with cluster-notebook 2026-12-20 (issue #542)

The place page now mounts the nucleus page's own cards; only where the rows come from differs. No API change was needed:

- `place(id).people` rows are `NucleusPerson`, the type a nucleus's `people` returns, so the app selects them with the same fields (`NUCLEUS_PERSON_SELECTION`) and maps them with the same code. On a place `hidden` is always false and `hide` null.
- `place(id).families` rows are the same `Household` type (`srpState`, `srpProblem`, `leaving` and the rest can be selected), so they are selected as a nucleus's families are (`NAMED_HOUSEHOLD_FIELDS`).
- `limit` is clamped to 1–100. The People card's "x of y" and "N more match without the filters" read `total` with `limit: 1`.
- An LSA's rights (their #569, PR #572) come through the existing flags (`canAddPerson`, `canStartFamily`, `Household.canChange`); there is no new field.
- `inSpaces` and `people(filter: "participating")` on a place also count the place's own spaces: a locality's, and for a cluster its own and its localities' (their PR #574). No change to the API's shape.

## A cluster's border on its map, agreed with cluster-notebook 2026-12-20 (their #568; issue #540)

- On a cluster, `Place.outline` has the same shape as a locality's: `geometry` is a MultiPolygon of its counties' outer border, merged into one; `name` is the cluster's name; `source` is the import's. It is null until the owner runs the import.
- A cluster's map draws only that border, never its localities' outlines. A locality's map keeps its town limits.

## A phone SRP would refuse, confirmed with cluster-notebook 2026-12-21 (their #582, PR #589; issue #547)

- A person save whose new or changed phone has a character other than a digit, hyphen, parentheses, space or "+" fails with `extensions: {code: "BAD_PHONE", field: "phones", index: n}`. `index` is the phone's place in the `phones` list as sent. Both updatePersonDetails and createPerson return it, and so does startMerge's `keeper` patch. Stored phones, including the other person's in a merge, are never checked.
- The app shows "Only digits, spaces, - ( ) and + are allowed." under that phone and keeps what was typed. Its routes pass `index` on with `{ error, code }`.

## An Area includes nuclei, confirmed with cluster-notebook 2026-12-22 (their #595, PR #597; issue #550)

- An Area *includes* nuclei; it never parents them. Each included nucleus keeps its own parent and counts up only through it.
- `Nucleus.includes { nuclei { id name parentName locality } others }`: those the caller may read, by name; `others` counts the rest. `Nucleus.includeCandidates` (same fields): what the caller may add now; empty when they can't edit the Area. `Nucleus.includedIn` lists the Areas a nucleus is in.
- The app reads `includes` and `includeCandidates` in separate requests (2026-12-23): the candidates only when the picker opens, so a failure there can't hide what the Area includes.
- `addAreaIncludes(areaId, nucleusIds)` is all or none; `removeAreaIncludes(areaId, nucleusIds)` ignores any not included. Refusals: NOT_FOUND, NOT_AN_AREA, FORBIDDEN; adding also AREA_IN_AREA, OTHER_CLUSTER, NOT_IN_AREA_PLACE, each with `extensions.nucleusId`.
- `group(includeChildren: true)` on an Area covers the included Neighborhoods and their Neighborhood subtrees; `childCount` counts them. The app shows an Area's page always over them, with no switch, and says its totals aren't added to the locality or cluster.
- Parent changes: PARENT_IS_AREA; updateNucleus also HAS_INCLUDES, AREA_IN_AREA, NOT_IN_AREA_PLACE, INCLUDED_IN_AREA. The app no longer offers an Area as a parent.
- Adding on an Area's page: a person in a chosen included Neighborhood (moveTo), else at a locality Area's locality, or at the cluster for a cluster Area. An activity in a chosen included nucleus (nucleusId), else the Area's nucleusId (a locality Area: at its locality); a cluster Area needs one of its nuclei or a locality (AREA_NEEDS_PLACE). linkActivity to an Area: AREA_HOLDS_NO_ACTIVITIES.

## A cluster Area includes whole localities, confirmed with cluster-notebook 2026-12-28 (their #742, PR #743, live at cc3ec78; issue #626)

- `addAreaLocalities(areaId, localityIds)` and `removeAreaLocalities(areaId, localityIds)`: all or none, return the
  Nucleus. Refusals: NOT_FOUND, NOT_AN_AREA, FORBIDDEN, AREA_IN_LOCALITY, NOT_A_LOCALITY, OTHER_CLUSTER.
- On an Area: `includedLocalities { id name nucleusCount peopleNotInNucleus }` and `localityCandidates { id name }`
  (empty for anyone who may not link localities).
- People in an Area's `group` carry `includedBy: [AreaLink { kind: NUCLEUS|LOCALITY, id, name }]` (null on other lists).
- With localities, `group` lists every Neighborhood in them and, for callers whose roles reach the locality, its people
  and activities in no nucleus (their `nucleus { id name }` is the locality's), after the nuclei. `namedCounts`,
  `activityTotals` (a row per locality at the end of `byNucleus`) and the report figures cover the whole localities.
- The app adds a Localities group to the Area's Change picker, on a cluster Area only, and lists each included
  locality in the card with "n nuclei · n not in a nucleus". It counts nothing itself.

## A cluster Area includes whole counties, confirmed with cluster-notebook 2026-12-28 (their #751, PR #753, live at e20dca1; owner Q305; issue #631)

- `addAreaCounties(areaId, counties: [String!]!)` and `removeAreaCounties` take county names and need the same rights as the locality pair. Adding is all or none. Removing a county that isn't included is ignored.
- An included county is kept live: it covers every locality of the cluster with that SRP county.
- On the Area: `includedCounties { name localityCount }` and `countyCandidates { name localityCount }`. `localityCount` may be 0, and the link stays. There is also `localitiesWithoutCounty: Int`, which we don't read.
- `includedLocalities` gains `byName` and `county`. byName true means linked by name, with or without a county covering it. byName false means there only through a county. `county` names the covering county.
- The two links are separate: removing a county keeps a by-name locality, and unticking a locality by name leaves it in through its county.
- `includedBy` gains kind `COUNTY`. We don't read it.
- Refusals:
  - NOT_FOUND, with `extensions.county` when no locality of the cluster is in that county. We say "No locality of this cluster is in {county}."
  - NOT_AN_AREA.
  - FORBIDDEN.
  - AREA_IN_LOCALITY, which we word "Only a cluster Area can include a county."
  - We match on the code, not the message.
- The app: a Counties group above Localities in the Change picker (tick and Save). The Included card lists each county as "County C · 4 localities" before the localities, and only by-name localities on their own. The title count includes counties.
- County comes from SRP's locality read, so a dev copy of real data has none.

## An Area's population counts whole localities by their own figure, confirmed with cluster-notebook 2026-12-28 (their #750, PR #752, merged 44cb085; owner Q304; issue #632)

- `group.estimates.totals.population` on an Area counts each locality the Area includes whole by the locality's own population, in place of its neighbourhoods' figures.
- `estimates.byLocality { localityId name population populationSource populationCounted }`: one row per whole locality. We read `localityId name population`.
- Each `estimates.byNucleus` row has `populationSource` and `populationCounted`. `populationCounted` is false when a whole locality's figure stands in for the nucleus's population. We read `populationCounted`.
- The app's ⓘ table lists the whole localities after the nuclei, and shows a not-counted nucleus population grey and in brackets.

## Reading every locality of a cluster, confirmed with cluster-notebook 2026-12-23 (their #596, PR #601; issue #554)

- `requestSrpClusterRead(cluster: String!, what: SrpReadWhat!, fullRosters: Boolean!): SrpReadGroup!`, Administrators only. cluster-notebook picks the localities: it files one request per locality and skips the rest, with why. EVERYTHING is a full read (`fullRosters: true`), as for one locality. Refusals: `FORBIDDEN`, `CLUSTER_NOT_SERVED`, `NOTHING_TO_READ` (every locality skipped).
- `srpReadGroups(cluster: String!, limit: Int!)`: newest first. `SrpReadGroup { id requestedAt requestedBy what fullRosters requests skipped { locality reason } counts { pending running paused failed done abandoned } done }`. `requests` are oldest first; `done` means none pending, running or paused.
- Skip reasons: `REQUEST_OPEN`, `NOT_READABLE`, `HAND_MADE_PLACES`, `EARLIER_PART_NEVER_READ` (ACTIVITIES needs neighbourhoods and people read first; ROSTERS needs all five tagged parts).
- `SrpReadRequest.groupId` (the group, or null) and `SrpReadRequest.holdsAllReads`: true when its stop holds every read (O044), false when only it waits. `srpReadLocalities.openRequest` carries both.
- Resume and abandon stay per locality request. A count of all localities is still one `requestSrpCount` per locality from the app.
- A first read: a filed locality where the read covers a tagged part (neighbourhoods, people, children's classes, junior youth groups, study circles) never read there. A roster-only read is never one. `srpClusterReadPlan(cluster: String!, what: SrpReadWhat!): { asks { locality firstRead } firstReads skipped { locality reason } }` (their #604, 2026-12-23) runs the same selection without filing anything, Administrators only; requestSrpClusterRead selects from it. The card shows "Includes N first reads." above the button from `firstReads`, and nothing for 0 (#559). Its "Skipped, …" lines and "Nothing to ask for." come from the plan's `skipped` and `asks` too (#561); the app keeps no copy of the rule, except for a count of all localities (every one without a request open).

## Activities waiting for SRP count at once (#563), confirmed with cluster-notebook 2026-12-23 (their #612)

- `ActivityWaiting { number: Int! participants: Int! }`: activities created here that are pending or being sent to SRP; participants are the people named as participants. Refused and failed creates never count.
- A nullable `waiting` on `ActivitySummary` and on `ActivityCounts`: a nucleus's summaries, a group's `activities` and its `byNucleus` rows, and `Place.activityTotals`. It is null when nothing waits.
- It follows the overrides field by field, everywhere. A nucleus's typed `number` or `participants` for a type gets nothing added. So the app shows `count + waiting` as given and never checks `isOverridden` for it.
- An `ActivitySummary` that was null can come back as an object with a null `number` and a `waiting` set.
- No count includes a waiting create. At DONE it moves from `waiting` into the count in the same commit, so the number doesn't dip. Participants then become SRP's figure. A create SRP took whose read-back failed is FAILED (NOT_READ_BACK) and shows at the next read.
- A create at a locality counts at that locality (`Place.activityTotals`), not on any nucleus.
- The app shows a cell that includes waiting activities in amber, as it does a typed number. The owner, 2026-12-23: amber means "doesn't match SRP".

## People SRP doesn't have, kept on an activity here (#568, owner's #567), confirmed with cluster-notebook 2026-12-24 (their #616, PRs #617 and part 2)

- `addActivityPerson` / `removeActivityPerson` of someone SRP doesn't have: done at once, here only. The returned ActivityChange has `status: DONE, code: KEPT_HERE`, and it is not among the activity's `pendingChanges`. The roster already shows it, so the app re-reads once and doesn't poll.
- `createActivity` may name anyone. SRP gets the activity with the people it has, and the others are kept on it once it is made. A pending create's `people` lists them all.
- `Activity.canAddPeopleNotInSrp`, `Nucleus.activityPeopleNotInSrpAllowed` and the place's field are true whenever the caller may change or create activities. `PERSON_DETAILS_MISSING` no longer comes from activity changes. `PERSON_NOT_IN_SRP` stays, for completions and corrections only.
- `RosterPerson.inSrp` is false for someone kept here only: the app shows the red SRP dot. `RosterPerson.possibleMatch: Boolean!` marks a here-only entry with the same name and role as someone SRP lists on that activity whom we hold no record of. Both entries are shown, nothing is merged, and the entry is left out of `notInSrp`. The app shows a grey "Possible match" tag.
- `notInSrp: ActivityNotInSrp { participants: Int!, facilitators: Int! }` is given wherever `waiting` is: ActivitySummary, a nucleus's `activityTotals` and `group(...).activities` with their `byNucleus` rows, and `Place.activityTotals` on both sides. It is never on devotionals, and it is null when there are none. It counts people kept on open activities here only, who are on them now, and it is never inside SRP's figures. Where a nucleus's value is typed in, that part is 0. The app shows the figure plus `notInSrp`, in amber, like `waiting`. The summary's `facilitators` gets its part too, but it isn't a figure on screen, so only participants make a row amber.

## A tutor's add person form, confirmed with cluster-notebook 2026-12-24 (their #628, with #635; issue #579)

- `PersonDetails.addsAsTutor: Boolean!` is on every PersonDetails, so it can always be requested. It is true only on a tutor's `newPersonTemplate`. The person editor then asks for a place, offers no address help and no note, and searches where the form was opened from.
- `Query.circleCreatePlaces { id name kind locationId clusterName }`, with no arguments, returns `[StudyPlace!]!`: every place in every cluster the caller tutors or tutored in.
  - `kind` is NUCLEUS or LOCALITY.
  - `locationId` is what `createPerson` takes as `moveTo`. It is null for a nucleus at its cluster, which can't be sent, so the form leaves those out.
  - `clusterName` (their #635) is the cluster the place is in. The form offers only the places whose `clusterName` is the form's cluster.
  - A `moveTo` in another cluster is refused `OTHER_CLUSTER`.
- `GET /api/person-new/places` reads it for the signed-in caller, with no further permission check: it returns only the caller's own places.

## Editing a finished activity, and an activity's dates (#647), confirmed with cluster-notebook 2026-12-30 (their #764, PRs #767 and #770; activity-ui #68)

- **Mutations.** Each returns an ActivityChange and waits for SRP like the others; the activity changes once SRP has it.
  - `addToEndedActivity(activityId, individualId, role, coFacilitator, items: [EndedItemInput{studyItem, itemStart, completed}], completed)`. On a class or group, the roster and each item given (no items: every completed item). On a finished circle, a participant gets the book's Completed mark and a tutor goes on the book. Only someone SRP has.
  - `removeFromEndedActivity`: the roster, and every completed item they are on.
  - `setEndedActivityCurrent(…, current)`: where `RosterPerson.canMarkCurrent`.
  - `setActivityDates(activityId, startDate, endDate)`: null leaves a date as it is; the end only on a finished activity.
  - `setStudyItemDates`: class or group only. SRP changes an item's dates only once everyone on it is marked completed (ITEM_NOT_ALL_COMPLETED).
  - `setItemFacilitator` and `removeItemFacilitator`: on a completed grade, text or book.
- **itemStart** is the item's start date, as on completedStudyItems; it tells a repeated grade apart. Leave it out when the name appears once; an ambiguous name without it is NO_SUCH_ITEM.
- **Who.** `changeKinds` gains ENDED_ADD, ENDED_REMOVE, ENDED_CURRENT, ACTIVITY_DATES, ITEM_DATES and ITEM_FACILITATOR: an Administrator, or a CSO, CIC or CIC collaborator whose area holds the activity. An open activity offers only ACTIVITY_DATES, plus the item kinds when it has a completed item. The app shows a control only for a kind in changeKinds (activity-ui's editActions).
- **canRemove stays false on a finished roster.** Offer its "−" (and a completed item's facilitator "−") by changeKinds, for entries with an individualId that are in SRP (activity-ui's endedRemovable). The coordinator chose a one-line confirm before it, because SRP takes their completion too.
- **Waiting changes (#770).** ActivityChange gains `items {name startDate completed}`, and ActivityChangePerson gains `current`, `coFacilitator` and `leaves`.
  - ENDED_ADD and ENDED_REMOVE list the items (`leaves` true for a remove).
  - ENDED_CURRENT carries the new `current`.
  - ACTIVITY_DATES carries startDate and endDate, null where unchanged.
  - ITEM_DATES carries the item as it stands, plus its new dates.
  - ITEM_FACILITATOR carries the item and one person, with `leaves` true for a remove.
- **Refusals.** The route words them with activity-ui's ACTIVITY_EDIT_REFUSALS. SC_TUTOR_CURRENT_HELD means the tutor-Current switch is off; it is on today, and canMarkCurrent is false whenever it is off.

## Roles and invitations, confirmed with cluster-notebook 2026-12-31 (their #810; na #673, owner Q314)

- `accessRoles: [String!]!`: the role keys that grant access (sign-in), including ABM, RIC and Administrator. RIC
  can't be granted yet. `grantsAccess: Boolean!` is also on RoleGrant and RoleHolding.
- `personAccess(individualId, clusterName) → PersonAccess | null`: `hasAccount accessRemovedAt invitationState
  (PENDING | DEFERRED | EXPIRED | NONE) invitationExpiresAt invitationId deferral { deferredAt deferredBy { PersonSummary } } canInvite
  canDefer`. No email. Null for a caller who may not read it. Readers: an Administrator, the cluster's CSO, or anyone
  who could grant one of the person's current roles in that cluster.
  - canInvite stays true while DEFERRED, because inviting clears the mark.
  - accessRemovedAt set means hasAccount is false; an invite re-points the old account.
- `setInvitationDeferred(individualId, clusterName, deferred) → InvitationDeferral | null` (null once cleared).
  - Any new invitation clears it.
  - Refused with ALREADY_HAS_ACCESS or INVITATION_PENDING.
  - Same callers as personAccess.
- inviteIndividual: a non-admin must pass a role and entityId they could grant, for someone in that place's cluster,
  and must be able to end every role the person already holds.
  - replaceExisting stays Administrator/CSO only.
  - The sender may resend or revoke their own invitations.
- adminPeopleList: new `anyAccessRole: Boolean` (not with role or noRole) and `invitationState`.
  - INVITED still works, but the app uses `invitationState: PENDING` instead.
  - With `involved`, people listed only for an old invitation or a removed login are left out; they come back with
    `invitationState: EXPIRED` or `accountState: NO_ACCOUNT`.
  - Rows gain `listedFor: [ROLE | ACCOUNT | ACCESS_REMOVED | INVITED | OLD_INVITATION | DEFERRED]` and
    `access: PersonAccess`.
- The app: invite, resend and cancel (`/api/admin/invitations` POST/PATCH) are open to anyone signed in; the list
  (GET) stays Administrators only. New routes: `/api/access` (personAccess), `/api/access/roles`, `/api/access/defer`.

## People whose SRP check failed (#684, Q310; cluster-notebook #820)

Confirmed with cluster-notebook 2026-12-31 (part 1, live at 5bacaaa): `srpFailedChecks(cluster: String): [SrpFailedCheck!]!`
lists people whose latest SRP person check ended FAILED, oldest first. Fields: `person { PersonSummary }`, `failedAt`,
`reason` (plain words), `errorKind`, `errorDetail`, `retryAfter`. Administrators see everyone; a CSO sees the people
in a cluster they serve; anyone else gets an empty list. Try again is the existing `checkSrpActivities(individualId)`.
Once a new check is queued the person leaves the list, so the app keeps its own "waiting" row until
`personSrpActivities.status` ends: DONE or NOT_FOUND, they're gone; FAILED, they're listed again.

Part 2, confirmed with cluster-notebook 2026-12-31 (live at 3330436, their #824): `srpDataWarnings(cluster: String):
[SrpDataWarning!]!`, values srp-client accepted but found odd, oldest first, same audience. Fields `person`, `code`,
`where` (a list, SRP's label for a grade or book, or a field's name; null for the record as a whole), `message`
(srp-client's plain words, never a personal value), `firstSeen`, `lastSeen`. Codes so far: book_dated_not_completed,
book_linked_complete_not_completed, book_linked_complete_no_date, date_display_unreadable,
activity_history_no_start_date, birthdate_display_mismatch. A later check that no longer reports one takes it off.

