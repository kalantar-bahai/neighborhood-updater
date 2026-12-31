'use client';

import { MoreWithoutFilters, PeopleListBar, PeopleListCount, PeopleListRow, PeopleListScroll } from './people/PeopleList';
import { useEffect, useRef, useState } from 'react';
import { PersonView, detailsLoad, personBeforeDetails, personFromDetails } from './PersonView';
import type { AgeCategory, Household, PermissionSet } from '@/lib/clusterNotebook';
import { PersonSearch, localityValue, individualDisplayName, groupByAddress, type AddressBook, type AddressGroup, btn, roleLabel, rolesToClear, AddPerson, PersonDetailsEditor } from '@kalantar-bahai/activity-ui';
import { usePlaceList } from './usePlaceList';
import type { PlacePerson } from '@/lib/placeLists';
import { useSettled } from './place/PlaceList';
import type { PlaceData } from '@/lib/place';
import { SHOW_ALL, type PlaceShow } from '@/lib/nucleusUrl';
import { SINGLE_ROLES, fetchDetails, fetchPeople, postHide, postMove, rolesAt, writeRole } from './people/api';
import { BirthdateFix } from './people/BirthdateFix';
import { PersonEditor } from './people/PersonEditor';
import { RoleMarks } from './people/RoleMarks';
import { childTag } from '@/lib/parentScope';
import { afterAddPick } from '@/lib/addPick';
import { type Details, type Editing, type Moves, type PendingMove, type RoleStatus } from './people/shared';
import InviteStep, { firstNameOf, useInviteStep } from './access/InviteStep';
import { AGE_FILTERS, applyHide, editorRoleList, canEditRole, defaultPeopleFilter, filterPeople, hiddenByFilters, isMoving, moreWithoutFilters, peopleCountLabel, peopleFilters, placeFilters, placePath, sortPeople, syncNote, type PersonRow } from '@/lib/people';

// People card. Everyone connected to the nucleus: role holders
// here, plus residents on a home nucleus. Ticking Resident moves someone here; unticking moves them out.
// It also shows activity, devotional host and age marks, and a panel
// any reader can open: the person's activities, then their details when cluster-notebook lets the caller see them.
// Its state is all here; the requests and the panel's pieces are in people/.

// The same card on a locality's or cluster's page (#542): only where the rows come from differs. A place's are searched,
// filtered and paged by cluster-notebook (usePlacePeople); there are no roles or residence of its own to change, no
// hiding, no sort by address (owner 2026-12-20), and + Add makes someone new there (canAddPerson).
type Props = Shared & (NucleusProps | { place: PlaceData; show: PlaceShow });

interface Shared {
  onOpenNucleus?: (name: string) => void;
  refreshKey: number;
  // Called after anything here that may change who the nucleus's members (or residents) are: a save, a hide or an
  // unhide, so the page can re-read its member count.
  onPeopleChanged: () => void;
}

export type AreaAdd = { cluster: string; only: string[]; atLocalities: { id: string; name: string }[] | undefined; start: string | null; optional: boolean };

interface NucleusProps {
  nucleus: string;
  // A parent page's "including" view (#189): child neighbourhoods' people too, each tagged with theirs. A child's
  // person's details, hide and the rest come from the server for that person (the person menu, Q191); roles and
  // residence are changed on the child's page (onOpenNucleus), whose roles, home and moves they depend on.
  includeChildren?: boolean;
  // Switches the page to "This neighbourhood only", where this nucleus's roles for anyone listed are changed.
  onShowOwn?: () => void;
  // An Area's page (#550): + Add makes someone new in one of its Neighborhoods, else its locality (or the cluster),
  // as a place page does; it holds no one itself.
  areaAdd?: AreaAdd | null;
  isHome: boolean;
  // The nucleus's cluster: where the invite step after a tick asks about the person's access (#673).
  cluster?: string;
  permissions: PermissionSet;
  // Called with the roles that were written here (even after a partial failure), so the page can
  // re-read those name lists.
  onRolesChanged: (roles: string[]) => void;
  // The filter the user chose, kept by the page: the card is remounted when children are switched on or off (#189),
  // and the choice holds through that (owner 2026-12-14). key: the nucleus and its type, so another starts afresh.
  chosenFilter: ChosenFilter | null;
  onChooseFilter: (c: ChosenFilter) => void;
}

export type ChosenFilter = { key: string; value: string };

const POLL_MS = 10_000;
const NONE: PermissionSet = { canRead: true, canWrite: false, canChangeIdentity: false, canDelete: false, canAssignRoles: false, assignableRoles: [], createableEntityTypes: [] };
const PLACE_FILTERS = placeFilters();
const NO_ROLES = () => {};

export default function PeopleCard(props: Props) {
  const { onOpenNucleus, refreshKey, onPeopleChanged } = props;
  const nuc = 'nucleus' in props ? props : null;
  const at = 'place' in props ? props : null;
  const nucleus = nuc?.nucleus ?? '';
  const { includeChildren = false, onShowOwn, isHome = false, permissions = NONE, onRolesChanged = NO_ROLES, areaAdd = null, cluster = '' } = nuc ?? {};
  const invite = useInviteStep();
  const [placeFilter, setPlaceFilter] = useState('all');
  const chosen = nuc ? nuc.chosenFilter : { key: '', value: placeFilter };
  const setChosen = nuc ? nuc.onChooseFilter : (c: ChosenFilter) => setPlaceFilter(c.value);
  const [nucleusRows, setRows] = useState<PersonRow[] | null>(null);
  const [moves, setMoves] = useState<Moves>({ here: null, out: null, srpAt: null });
  const [loadError, setLoadError] = useState('');
  // The first filter (owner 2026-12-14). It starts on Resident (home) or Member, decided once when the people first load
  // for this nucleus, type and children choice (defaultPeopleFilter; All if that would show nobody); re-reads never
  // change it. The user's own choice (chosen, kept by the page) holds on this nucleus and type, children on or off.
  const typeKey = nuc ? `${nucleus}|${isHome}` : '';
  const startKey = `${typeKey}|${includeChildren}`;
  const [start, setStart] = useState<{ key: string; value: string } | null>(null);
  const filter = !nuc ? placeFilter : chosen?.key === typeKey ? chosen.value : start?.key === startKey ? start.value : isHome ? 'resident' : 'member';
  const setFilter = (value: string) => setChosen({ key: typeKey, value });
  // Someone just added or given a role here: when the list is read again, show them even if the filters would not.
  const reveal = useRef<string | null>(null);
  const shownBy = useRef({ filter, age: 'all' as 'all' | AgeCategory });
  const [age, setAge] = useState<'all' | AgeCategory>('all');
  const [search, setSearch, settledSearch] = useSettled();
  // By name, or grouped by street and building (stage 4a).
  const [sortBy, setSortBy] = useState<'name' | 'address'>('name');
  const [book, setBook] = useState<AddressBook>({ streets: [], buildings: [] });
  const [editing, setEditing] = useState<Editing | null>(null);
  const [ticked, setTicked] = useState<string[]>([]);
  const [resident, setResident] = useState(false);
  const [pendingMove, setPendingMove] = useState<PendingMove | null>(null);
  // + Add (#664): the roles they hold where they live now, read when they are picked, and whether they keep them.
  const [oldRoles, setOldRoles] = useState<{ id: string; roles: string[] } | null>(null);
  const [addKeep, setAddKeep] = useState(true);
  // Someone listed (#666): the last role tick's answer, shown beside it (error null: saved).
  const [roleStatus, setRoleStatus] = useState<RoleStatus | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [cardError, setCardError] = useState('');
  const [adding, setAdding] = useState(false);
  const [reloads, setReloads] = useState(0);
  const [details, setDetails] = useState<Details | null>(null);
  // The open "Hide…" confirm (its reason as typed), and a Hide/Unhide error, for the open person.
  // The open person's "Edit details" screen is showing.
  // The person whose "Edit details" screen is open, as they were when it opened: the screen stays open even if they
  // drop off the list meanwhile (#173), e.g. someone else hides them.
  // readOnly: opened with Inspect (Q191), the same screen as Edit details.
  const [detailsFor, setDetailsFor] = useState<{ id: string; nucleus: string | null; inSrp: boolean; householdSize: number; readOnly: boolean } | null>(null);

  // A place's people, a page at a time (#542); nothing is read for a nucleus.
  const placePeople = usePlaceList<PlacePerson>('people', at?.place.id ?? null, at?.show ?? SHOW_ALL, { filter, age, search: settledSearch, sort: 'FIRST_NAME' }, refreshKey + reloads);
  const rows: PersonRow[] | null = nuc ? nucleusRows : placePeople.rows;

  useEffect(() => {
    if (!nuc) return;
    let live = true;
    fetchPeople(nucleus, includeChildren)
      .then(data => {
        if (!live) return;
        setRows(data.people); setMoves(data.move ?? { here: null, out: null, srpAt: null }); setBook(data.addressBook ?? { streets: [], buildings: [] }); setLoadError('');
        setStart(s => (s?.key === startKey ? s : { key: startKey, value: defaultPeopleFilter(data.people, isHome, includeChildren) }));
        const id = reveal.current;
        reveal.current = null;
        const r = id ? data.people.find((p: PersonRow) => p.id === id) : undefined;
        const { filter: f, age: a } = shownBy.current;
        if (r && hiddenByFilters(r, f, a, includeChildren)) {
          setChosen({ key: typeKey, value: 'all' }); setAge('all');
        }
      })
      .catch((e: unknown) => { reveal.current = null; if (live) setLoadError(e instanceof Error ? e.message : String(e)); });
    return () => { live = false; };
  }, [nuc ? nucleus : null, includeChildren, refreshKey, reloads, isHome, startKey, typeKey, setChosen]); // eslint-disable-line react-hooks/exhaustive-deps

  // What the list shows now, for the re-read after a save (reveal).
  useEffect(() => { shownBy.current = { filter, age }; });

  // While a move is on its way to SRP, re-read every 10 s until it lands (or the card closes).
  const moving = rows ? isMoving(rows) : false;
  useEffect(() => {
    if (!moving) return;
    const timer = setInterval(() => setReloads(n => n + 1), POLL_MS);
    return () => clearInterval(timer);
  }, [moving]);

  const canMove = isHome && permissions.canWrite;
  // Only these callers get the Resident and roles editor in a person's panel.
  const canEditPerson = permissions.canAssignRoles || canMove;
  const canAdd = permissions.canWrite && canEditPerson;

  // The person whose editor is open, read by async work that must not land on someone else.
  const editingId = useRef<string | null>(null);
  // Counts details requests, so only the newest answer is shown (closing and reopening a person asks again).
  const detailsRequest = useRef(0);

  // pre: boxes ticked for them on opening (Q208), only where the user could tick them.
  function startEdit(e: Editing, pre?: { resident: boolean; roles: string[] }) {
    if (saving) return;
    editingId.current = e.id;
    setEditing(e);
    setTicked(pre ? [...e.roles, ...pre.roles.filter(r => !e.roles.includes(r))] : e.roles);
    setResident(pre ? pre.resident : e.isResident);
    setPendingMove(null);
    setRoleStatus(null);
    setSaveError('');
    setCardError('');
    setDetailsFor(null);
    setAdding(false);
    // Read details on each open. Someone picked through + Add isn't one of this nucleus's people yet, so theirs are read
    // as from Home (no nucleus), and they open in the same view as anyone (the owner missed their notes, 2026-12-14).
    setDetails({ personId: e.id, status: 'loading' });
    loadDetails(e.id, e.isNew ? null : nucleusOf(e.id));
    // Picked through + Add: their roles where they live now, read at once, so the move shows with the ticks (#664).
    // If the read fails they keep their roles there, the default anyway: nothing is cleared.
    setOldRoles(null);
    setAddKeep(true);
    const old = e.isNew && residentEnabled(e) ? oldNucleusOf(e) : null;
    if (old) {
      rolesAt(old, e.id).catch(() => []).then(roles => { if (editingId.current === e.id) setOldRoles({ id: e.id, roles }); });
    }
  }

  async function loadDetails(personId: string, at: string | null) {
    const request = ++detailsRequest.current;
    const next = await fetchDetails(at, personId);
    // Drop the answer if the panel has closed or switched to someone else meanwhile.
    if (editingId.current === personId && detailsRequest.current === request) setDetails(next);
  }

  function close() {
    editingId.current = null;
    // Someone just made with Add person may live here already (Q208): read the list again, even after Cancel.
    if (editing?.made) setReloads(n => n + 1);
    setEditing(null);
  }
  // Closing the open person by its name: a note typed and not saved asks first (Q194). Not while a tick saves; the
  // header stays clickable then, as dropping the click also drops its sticky padding and moves the ticks (#680).
  const notesDirty = useRef(false);
  function askClose() {
    if (saving) return;
    if (notesDirty.current && !window.confirm('Discard your changes?')) return;
    notesDirty.current = false;
    close();
  }

  // The nucleus a person's row belongs to, and the rights there (#189).
  // On a place's page there is no nucleus to read them at: their details are cluster-notebook's rule for the person.
  const nucleusOf = (personId: string): string | null => (nuc ? rows?.find(r => r.id === personId)?.nucleus ?? nucleus : null);
  const fromChild = (personId: string) => !!nuc && nucleusOf(personId) !== nucleus;

  const fromRow = (r: PersonRow): Editing => ({
    id: r.id, name: r.name, roles: r.roles, isResident: r.isResident, isNew: false,
    placePath: placePath(r.place), homeNucleus: r.place?.homeNucleus ?? null, unhideFirst: false, household: r.household,
  });

  // Roles offered in the editor: the known ones plus any this person already holds.
  function editorRoles(e: Editing): string[] {
    return editorRoleList(isHome, e.roles);
  }

  // Resident can be ticked or unticked only where there is somewhere to move them.
  function residentEnabled(e: Editing): boolean {
    return canMove && Boolean(e.isResident ? moves.out : moves.here);
  }

  // The nucleus they'd move from, for someone moving in.
  const oldNucleusOf = (target: Editing): string | null => (target.homeNucleus && target.homeNucleus !== nucleus ? target.homeNucleus : null);

  // The roles the ticks change, and the user's OK where one replaces someone (false: they said no).
  function changedRoles(target: Editing): string[] {
    return editorRoles(target).filter(role => canEditRole(permissions, role) && target.roles.includes(role) !== ticked.includes(role));
  }
  function replaceOk(target: Editing, role: string): boolean {
    if (!SINGLE_ROLES.includes(role)) return true;
    const current = (rows ?? []).find(r => r.id !== target.id && r.roles.includes(role));
    return !current || window.confirm(`This replaces ${current.name} as ${roleLabel(role).label.toLowerCase()}.`);
  }
  function okToReplace(target: Editing, changed: string[]): boolean {
    return changed.every(role => !ticked.includes(role) || replaceOk(target, role));
  }

  // + Add's move, while Resident is ticked (only someone not living here is picked through it).
  function addMove(target: Editing): PendingMove | null {
    if (!target.isNew || resident === target.isResident || target.isResident || !moves.here) return null;
    const old = oldNucleusOf(target);
    return { personId: target.id, kind: 'in', to: moves.here, oldNucleus: old, oldName: old ?? '',
      oldRoles: oldRoles?.id === target.id ? oldRoles.roles : [], keep: addKeep };
  }

  // + Add's one button (#664): the same calls, in the same order, as Save and then Move.
  async function add(target: Editing) {
    const move = addMove(target);
    const changed = changedRoles(target);
    if (!move && changed.length === 0) { close(); return; }
    if (!okToReplace(target, changed)) return;
    await finish(target, move);
  }

  // Someone hidden here, picked through + Add, is unhidden before anything is written for them (if that fails, nothing
  // is). Throws on failure; answers with the person as they are now.
  async function unhideIfNeeded(target: Editing): Promise<Editing> {
    if (!target.unhideFirst) return target;
    await postHide(nucleus, target.id, false);
    // Show them as unhidden at once (and under All, so their open row stays in view), then re-read.
    setRows(rs => rs && rs.map(r => r.id === target.id ? { ...r, hidden: false, hide: null } : r));
    if (filter === 'hidden') setFilter('all');
    setReloads(n => n + 1);
    onPeopleChanged();
    if (target.roles.length > 0) onRolesChanged(target.roles);
    const next = { ...target, unhideFirst: false };
    if (editingId.current === target.id) setEditing(next);
    return next;
  }

  // Someone listed (#666, owner Q313 A): a role tick saves when tapped, one write for that role. The tick is held while
  // it goes; if it fails, it goes back and the error shows beside it.
  async function tapRole(target: Editing, role: string, on: boolean) {
    if (saving) return;
    if (on && !replaceOk(target, role)) return;
    const undo = (t: string[]) => (on ? t.filter(r => r !== role) : [...t, role]);
    setTicked(t => (on ? [...t, role] : t.filter(r => r !== role)));
    setRoleStatus(null);
    setSaveError('');
    setSaving(true);
    try {
      const now = await unhideIfNeeded(target);
      await writeRole(nucleus, role, now.id, on);
      if (editingId.current === now.id) {
        setEditing({ ...now, roles: on ? [...now.roles, role] : now.roles.filter(r => r !== role) });
        setRoleStatus({ role, error: null });
      }
      // The invite step (#673): only for a role that grants access, to someone not yet invited; InviteStep decides.
      if (on) invite.offer({ id: now.id, firstName: firstNameOf(now.name) }, role, { nucleus });
      setReloads(n => n + 1);
      onPeopleChanged();
      onRolesChanged([role]);
    } catch (e: unknown) {
      if (editingId.current === target.id) {
        setTicked(undo);
        setRoleStatus({ role, error: e instanceof Error ? e.message : String(e) });
      }
    } finally {
      setSaving(false);
    }
  }

  // Someone listed: Resident ticked or unticked asks the move under the ticks (Move and Cancel); nothing is sent until Move.
  async function tapResident(target: Editing, on: boolean) {
    if (saving) return;
    setResident(on);
    setSaveError('');
    setRoleStatus(null);
    if (on === target.isResident) { setPendingMove(null); return; }
    if (target.isResident && moves.out) {
      setPendingMove({
        personId: target.id, kind: 'out', to: moves.out, oldNucleus: nucleus, oldName: moves.here?.name ?? nucleus,
        oldRoles: ticked.filter(r => canEditRole(permissions, r)), keep: true,
      });
    } else if (!target.isResident && moves.here) {
      const old = oldNucleusOf(target);
      setSaving(true);
      try {
        const oldRoles = old ? await rolesAt(old, target.id) : [];
        // Drop the answer if the person switched to someone else while we were asking.
        if (editingId.current !== target.id) return;
        setPendingMove({ personId: target.id, kind: 'in', to: moves.here, oldNucleus: old, oldName: old ?? '', oldRoles, keep: true });
      } catch (e: unknown) {
        if (editingId.current !== target.id) return;
        setResident(target.isResident);
        setSaveError(e instanceof Error ? e.message : String(e));
      } finally {
        setSaving(false);
      }
    }
  }

  // The move's Cancel puts Resident back; Move unhides first if needed, then moves (finish: the same calls as before).
  function setListedMove(target: Editing, m: PendingMove | null) {
    setPendingMove(m);
    if (!m) setResident(target.isResident);
  }
  async function moveListed(target: Editing, m: PendingMove | null) {
    let now: Editing;
    setSaving(true);
    try {
      now = await unhideIfNeeded(target);
    } catch (e: unknown) {
      if (editingId.current === target.id) setSaveError(e instanceof Error ? e.message : String(e));
      setSaving(false);
      return;
    }
    await finish(now, m);
  }

  // Move (if confirmed), then role changes. A move refused at once stops everything.
  async function finish(target: Editing, move: PendingMove | null) {
    setSaving(true);
    setSaveError('');
    const written: string[] = [];
    let moved = false;
    try {
      let rolesHere = ticked;
      if (move) {
        await postMove(nucleus, target.id, move.to.id);
        moved = true;
        const clear = rolesToClear(move.oldRoles, () => true, move.keep);
        if (move.kind === 'out') {
          rolesHere = ticked.filter(r => !clear.includes(r));
        } else if (move.oldNucleus) {
          for (const role of clear) await writeRole(move.oldNucleus, role, target.id, false);
        }
      }
      for (const role of editorRoles(target)) {
        if (!canEditRole(permissions, role) || target.roles.includes(role) === rolesHere.includes(role)) continue;
        await writeRole(nucleus, role, target.id, rolesHere.includes(role));
        written.push(role);
      }
      // Only someone picked through + Add; an edit to someone in the list never changes the filters (review of #446).
      reveal.current = target.viaAdd ? target.id : null;
      close();
      setPendingMove(null);
    } catch (e: unknown) {
      reveal.current = null;
      const message = e instanceof Error ? e.message : String(e);
      setPendingMove(null);
      if (moved) {
        // The editor no longer matches the person (they have moved); close it and say what didn't save.
        close();
        setCardError(`${target.name} was moved, but a role change didn't save: ${message}`);
      } else {
        setSaveError(message);
      }
    } finally {
      setSaving(false);
      // Re-read this card, and the page's name lists for whatever did save.
      setReloads(n => n + 1);
      if (moved || written.length > 0) onPeopleChanged();
      if (written.length > 0) onRolesChanged(written);
    }
  }

  // After an action from the person menu (Q191: hide, unhide, archive, delete): close the panel and read the list
  // again. Role holders who were hidden or archived drop out of the page's name lists, so those are read again too.
  function personChanged(personId: string, person?: PersonRow) {
    const held = rows?.find(r => r.id === personId)?.roles ?? [];
    // A hide or unhide answers with the person: the name leaves (or returns to) the list at once (#358).
    if (person) setRows(rs => rs && applyHide(rs, person));
    if (editingId.current === personId) close();
    setReloads(n => n + 1);
    onPeopleChanged();
    if (held.length > 0) onRolesChanged(held);
  }

  // Only a first load that fails replaces the card. A failed re-read keeps the list, with a note above it.
  const listError = nuc ? loadError : placePeople.error;
  if (!rows) {
    return listError
      ? <div style={{ fontSize: 13, color: '#c53030' }}>{listError}</div>
      : <div style={{ fontSize: 13, color: '#718096' }}>Loading people…</div>;
  }

  const filters = nuc ? peopleFilters(rows, isHome) : PLACE_FILTERS;
  const activeFilter = filters.some(f => f.key === filter) ? filter : 'all';
  // Sorting by first name until the owner decides what sort they want (2026-11-21). A place's come filtered and sorted.
  const shown = nuc ? sortPeople(filterPeople(rows, activeFilter, search, age, includeChildren), 'first') : rows;
  const more = nuc ? moreWithoutFilters(rows, activeFilter, age, search, includeChildren) : placePeople.withoutFilters;
  // The count line: "12 of 85 people" (a place's numbers are cluster-notebook's, for its switches).
  const countLabel = nuc
    ? peopleCountLabel(shown.length, rows.filter(r => r.hidden === (activeFilter === 'hidden')).length, activeFilter === 'hidden')
    : peopleCountLabel(placePeople.matching, placePeople.total);
  const placeName = at?.place.name ?? null;
  // Whether anyone is here at all: a place's rows are only those the filters let through.
  const anyone = nuc ? rows.length > 0 : placePeople.total > 0 || rows.length > 0;

  const editor = (e: Editing) => (
    <PersonEditor e={e} isHome={isHome} permissions={permissions} roles={editorRoles(e)} residentEnabled={residentEnabled(e)}
      resident={resident} setResident={setResident} ticked={ticked} setTicked={setTicked}
      pendingMove={e.isNew ? addMove(e) : pendingMove} setPendingMove={e.isNew ? m => setAddKeep(m?.keep ?? true) : m => setListedMove(e, m)}
      srpAt={moves.srpAt} saving={saving} saveError={saveError} close={close} finish={e.isNew ? finish : moveListed}
      adding={e.isNew} add={add} tapRole={(role, on) => tapRole(e, role, on)} tapResident={on => tapResident(e, on)} roleStatus={roleStatus}
      invite={invite.step && cluster && invite.step.person.id === e.id ? <InviteStep key={invite.step.key} cluster={cluster} step={invite.step} /> : null} />
  );


  // The panel under an existing person's row: details when permitted, activities, the editor or a Close
  // button, then (via the person menu) Hide or Unhide. Close is off while a save, hide or unhide is in flight, so a refusal's
  // message can't be dropped unseen (#356).
  // The open person: the shared PersonView (#373: the same as the popup and the admin Roles card). Its header replaces the
  // row's name, stays at the top of the list while the panel scrolls, and closes the panel on click.
  // Someone picked through + Add, not listed here yet: the same view as an opened row (Inspect, Edit, Activities, Notes),
  // with the Resident and role ticks as its first section. Without details (they can't be read), the ticks still show.
  const newPanel = (e: Editing) => {
    const d = details?.personId === e.id ? details : null;
    const person = d?.status === 'ok' && d.details ? personFromDetails(d.details) : personBeforeDetails(e.id, e.name, null, e.homeNucleus);
    return (
      <PersonView person={person} details={detailsLoad(d)} editDisabled={saving}
        onOpenDetails={readOnly => d?.details && setDetailsFor({ id: e.id, nucleus: null, inSrp: d.details.individual.inSrp, householdSize: e.household?.size ?? 0, readOnly })}
        onOpenNucleus={onOpenNucleus} here={nuc ? nucleus : null} onChanged={(what, p) => (what === 'sent' ? onPeopleChanged() : personChanged(e.id, p))}
        onHeaderClick={askClose} onNotesDirty={dirty => { notesDirty.current = dirty; }}
        // Where they can be ticked Resident here, that is the way to place them; one way, not two (coordinator, #450).
        offerAdd={!(isHome && residentEnabled(e))}
        // First, under the header (#664, Q312 A): nothing above it loads late, so a quick tap lands on the button.
        top={nuc ? (
          <div className="pd-section">
            <div className="pd-section-label">In this nucleus</div>
            {editor(e)}
          </div>
        ) : (
          <div className="pd-section" style={{ alignItems: 'flex-start' }}>
            <button type="button" disabled={saving} onClick={close} style={btn('white', '#4a5568', '#cbd5e0')}>Close</button>
          </div>
        )} />
    );
  };

  const panel = (e: Editing, r: PersonRow) => (
    <PersonView person={{ id: r.id, name: r.name, inSrp: r.inSrp, archived: false, placeSync: r.placeSync, participation: r.participation, nucleus: r.place?.homeNucleus ?? null }}
      details={detailsLoad(details?.personId === e.id ? details : null)} editDisabled={saving}
      onOpenDetails={readOnly => setDetailsFor({ id: r.id, nucleus: nucleusOf(r.id), inSrp: r.inSrp, householdSize: r.household?.size ?? 0, readOnly })}
      onOpenNucleus={onOpenNucleus} here={nuc ? nucleus : null} onChanged={(what, person) => (what === 'sent' ? onPeopleChanged() : personChanged(r.id, person))}
      nameExtra={<ChildTag page={placeName ?? nucleus} row={r} />} action={<RoleMarks row={r} isHome={isHome} />} onHeaderClick={askClose} onNotesDirty={d => { notesDirty.current = d; }}>
      {fromChild(e.id) ? (
        <div className="pd-section" style={{ alignItems: 'flex-start' }}>
          <div className="pd-section-label">Lives in {nucleusOf(e.id)}</div>
          <div style={{ fontSize: 13, color: '#4a5568' }}>
            To change their roles or residence here, choose &ldquo;This neighbourhood only&rdquo;.
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {onShowOwn && <button type="button" onClick={onShowOwn} style={btn('white', '#3182ce', '#bee3f8')}>This neighbourhood only</button>}
            <button type="button" disabled={saving} onClick={close} style={btn('white', '#4a5568', '#cbd5e0')}>Close</button>
          </div>
        </div>
      ) : canEditPerson ? (
        <div className="pd-section">
          <div className="pd-section-label">In this nucleus</div>
          {editor(e)}
        </div>
      ) : (
        <div className="pd-section" style={{ alignItems: 'flex-start' }}>
          <button type="button" disabled={saving} onClick={close} style={btn('white', '#4a5568', '#cbd5e0')}>Close</button>
        </div>
      )}
    </PersonView>
  );

  return (
    <div>
      {listError && (
        <div role="alert" style={{ fontSize: 13, color: '#c53030', marginBottom: 8, display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <span>Couldn&apos;t refresh this list: {listError}</span>
          <button type="button" onClick={() => setReloads(n => n + 1)} style={btn('white', '#4a5568', '#cbd5e0')}>Try again</button>
        </div>
      )}
      {/* The list's parts are shared with Admin → Roles (PeopleList). */}
      <PeopleListBar search={search} onSearch={setSearch}
        filters={[
          { label: 'Filter people', value: activeFilter, options: filters, onChange: setFilter },
          { label: 'Filter by age', value: age, options: AGE_FILTERS, onChange: v => setAge(v as 'all' | AgeCategory) },
          { label: 'Sort people', value: sortBy, options: nuc ? [{ key: 'name', label: 'By name' }, { key: 'address', label: 'By address' }] : [{ key: 'name', label: 'By name' }], onChange: v => setSortBy(v as 'name' | 'address') },
        ]}
        action={(nuc ? canAdd : at?.place.canAddPerson) && (
          <button type="button" disabled={saving} onClick={() => { setAdding(a => !a); close(); }} style={btn('#3182ce', 'white')}>+ Add</button>
        )} />

      {cardError && <div style={{ fontSize: 12, color: '#c53030', marginBottom: 6 }}>{cardError}</div>}
      {/* + Add on a place's page: someone new, in a locality here and no nucleus; on a cluster the form asks which (#538).
          Someone already recorded is opened, as from the list. */}
      {adding && at && (
        <AddPerson clusters={[at.place.cluster.name]} startNucleus={at.place.type === 'CLUSTER' ? null : localityValue(at.place.id)}
          atLocalities={at.place.type === 'CLUSTER' ? at.place.localities.map(l => ({ id: l.id, name: l.name })) : [{ id: at.place.id, name: at.place.name }]}
          onClose={() => setAdding(false)}
          onMade={d => { setAdding(false); setReloads(n => n + 1); onPeopleChanged(); startEdit({ id: d.individual.id, name: individualDisplayName(d.individual), roles: [], isResident: false, isNew: true, placePath: '', homeNucleus: null, unhideFirst: false, household: null }); }}
          onExisting={m => { setAdding(false); startEdit({ id: m.id, name: m.name, roles: [], isResident: false, isNew: true, placePath: '', homeNucleus: m.nucleus ?? null, unhideFirst: false, household: null }); }} />
      )}
      {adding && areaAdd && (
        <AddPerson clusters={[areaAdd.cluster]} only={areaAdd.only} startNucleus={areaAdd.start} atLocalities={areaAdd.atLocalities}
          placeOptional={areaAdd.optional} onClose={() => setAdding(false)}
          onMade={d => { setAdding(false); setReloads(n => n + 1); onPeopleChanged(); startEdit({ id: d.individual.id, name: individualDisplayName(d.individual), roles: [], isResident: false, isNew: true, placePath: '', homeNucleus: null, unhideFirst: false, household: null }); }}
          onExisting={m => { setAdding(false); startEdit({ id: m.id, name: m.name, roles: [], isResident: false, isNew: true, placePath: '', homeNucleus: m.nucleus ?? null, unhideFirst: false, household: null }); }} />
      )}
      {adding && nuc && !areaAdd && (
        <PersonSearch
          at={nucleus}
          hiddenIds={rows.filter(r => r.hidden).map(r => r.id)}
          onCancel={() => setAdding(false)}
          onPick={p => {
            // A child neighbourhood's person (on a parent page, #189) is someone new here: the editor sets roles here.
            const existing = rows.find(r => r.id === p.id && (r.nucleus ?? nucleus) === nucleus);
            // Their row must be visible for its editor to show (a hidden person's only under Hidden).
            if (existing) { setFilter(existing.hidden ? 'hidden' : 'all'); setAge('all'); setSearch(''); }
            if (existing) { startEdit({ ...fromRow(existing), unhideFirst: existing.hidden, viaAdd: existing.hidden }); return; }
            // Not listed here: by where they really live (Q208), never a Resident box to tick for what is already so.
            const fresh: Editing = { id: p.id, name: p.name, roles: [], isResident: false, isNew: true, placePath: p.place, homeNucleus: p.homeNucleus, unhideFirst: false, household: (p.household ?? null) as Household | null, viaAdd: true, made: p.made };
            const step = afterAddPick({ made: Boolean(p.made), homeNucleus: p.homeNucleus }, { nucleus, isHome },
              { resident: residentEnabled(fresh), member: !isHome && canEditRole(permissions, 'member') });
            if (step.kind === 'done') {
              // Made here: a resident already. Read the list (they show, whatever the filters) and the page's counts.
              reveal.current = p.id;
              setAdding(false);
              setReloads(n => n + 1);
              onPeopleChanged();
              return;
            }
            startEdit({ ...fresh, isResident: step.isResident }, { resident: step.resident, roles: step.roles });
          }}
        />
      )}
      {editing?.isNew && <div style={{ marginBottom: 8 }}>{newPanel(editing)}</div>}

      {!anyone ? (
        <div style={{ fontSize: 13, color: '#718096' }}>{nuc ? 'No one is connected to this nucleus yet.' : 'No one.'}</div>
      ) : (
        <PeopleListScroll openKey={editing && !editing.isNew ? editing.id : null}
          openReady={Boolean(editing && details?.personId === editing.id && details.status !== 'loading')}>
          {(sortBy === 'address' ? groupByAddress(shown, book) : [{ key: 'all', title: '', rows: shown }] as AddressGroup<PersonRow>[]).map(g => (
            <div key={g.key}>
              {g.title && <div style={{ fontSize: 12, fontWeight: 700, color: '#4a5568', background: '#f7fafc', padding: '4px 6px', marginTop: 4 }}>{g.title}</div>}
              {g.rows.map(r => {
                const note = syncNote(r.placeSync);
                const open = editing && !editing.isNew && editing.id === r.id ? editing : null;
                return (
                  <div key={r.id} data-list-open={open ? '' : undefined} style={{ borderBottom: '1px solid #f7fafc', padding: '6px 0' }}>
                    {!open && (
                      <PeopleListRow name={r.name} inSrp={r.inSrp} nameExtra={<ChildTag page={placeName ?? nucleus} row={r} />} marks={<RoleMarks row={r} isHome={isHome} />}
                        onPick={!saving ? () => startEdit(fromRow(r)) : undefined} />
                    )}
                    {note?.tone === 'error' && <div style={{ fontSize: 12, color: '#c53030' }}>{note.text}</div>}
                    {r.placeSync?.status === 'refused' && r.placeSync.birthdatePerson && (
                      <BirthdateFix id={r.placeSync.birthdatePerson.id} name={individualDisplayName(r.placeSync.birthdatePerson)} onSaved={() => setReloads(n => n + 1)} />
                    )}
                    {note?.tone === 'held' && !open && <div style={{ fontSize: 12, color: '#744210' }}>{note.text}</div>}
                    {open && panel(open, r)}
                  </div>
                );
              })}
            </div>
          ))}
          {shown.length === 0 && <div style={{ fontSize: 13, color: '#718096' }}>No matches.</div>}
          {/* A place's list comes a page at a time. */}
          {placePeople.seeMore && (
            <button type="button" disabled={placePeople.loadingMore} onClick={placePeople.seeMore}
              style={{ fontSize: 14, color: '#2b6cb0', background: 'none', border: 'none', cursor: 'pointer', minHeight: 44, padding: '0 4px' }}>
              {placePeople.loadingMore ? 'Loading…' : 'See more'}
            </button>
          )}
        </PeopleListScroll>
      )}
      {/* Outside the scrolling list, so it stays put (owner, 2026-11-21). */}
      {anyone && <PeopleListCount>{countLabel}</PeopleListCount>}
      {/* Someone matching the search whom the filters leave out doesn't look missing (as on Admin → Roles). */}
      {more > 0 && <MoreWithoutFilters count={more} onClear={() => { setFilter('all'); setAge('all'); }} />}
      {/* Outside the list, so a changed name that no longer matches the search doesn't close it. */}
      {detailsFor && details?.personId === detailsFor.id && details.details && (
        <PersonDetailsEditor nucleus={detailsFor.nucleus} details={details.details} inSrp={detailsFor.inSrp} householdSize={detailsFor.householdSize} addressBook={book}
          readOnly={detailsFor.readOnly}
          onClose={() => setDetailsFor(null)}
          // A move saved in Edit details: as after Move (the panel closes, the people and the name lists re-read).
          onMoved={() => personChanged(detailsFor.id)}
          onSaved={next => {
            // Show the saved values at once, and re-read the list for a changed name.
            const id = detailsFor.id;
            if (editingId.current === id) setDetails({ personId: id, status: 'ok', details: next });
            setReloads(n => n + 1);
          }} />
      )}
    </div>
  );
}

// " · Maple Annex" after a child neighbourhood's person on a parent page (#189); nothing for this nucleus's own.
function ChildTag({ page, row }: { page: string; row: PersonRow }) {
  const tag = row.nucleus ? childTag(page, row.nucleus) : '';
  return tag ? <span style={{ color: '#718096', fontSize: 13 }}>{tag}</span> : null;
}
