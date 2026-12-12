'use client';

import { useEffect, useRef, useState } from 'react';
import { PersonSrpDot } from './SrpBadge';
import { PersonPanel, personDetailsView, type DetailsState } from './PersonPanel';
import type { AgeCategory, PermissionSet } from '@/lib/clusterNotebook';
import PersonSearch from './PersonSearch';
import { ActivitiesSection } from './people/ActivitiesSection';
import { SINGLE_ROLES, fetchDetails, fetchPeople, postHide, postMove, rolesAt, writeRole } from './people/api';
import { FullListDialog } from './people/FullListDialog';
import { HideSection } from './people/HideSection';
import { PersonDetailsEditor } from './people/PersonDetailsEditor';
import { PersonEditor } from './people/PersonEditor';
import { RoleMarks } from './people/RoleMarks';
import { childTag, itemPermissions } from '@/lib/parentScope';
import { groupByAddress, type AddressBook, type AddressGroup } from '@/lib/addressGroups';
import { btn, type Details, type Editing, type HideConfirm, type Moves, type PendingMove } from './people/shared';
import {
  AGE_FILTERS, applyHide, editorRoleList, canEditRole, filterPeople, isMoving,
  peopleCountLabel, peopleFilters, placePath, roleLabel, rolesToClear, sortPeople, syncNote,
  type PersonRow,
} from '@/lib/people';

// People card. Everyone connected to the nucleus: role holders
// here, plus residents on a home nucleus. Ticking Resident moves someone here; unticking moves them out.
// It also shows activity, devotional host and age marks, and a panel
// any reader can open: the person's activities, then their details when cluster-notebook lets the caller see them.
// Its state is all here; the requests and the panel's pieces are in people/.

interface Props {
  nucleus: string;
  // A parent page's "including" view (#189): child neighbourhoods' people too, each tagged with theirs. A child's
  // person is read, edited and hidden at that child, with allPermissions' rights there; roles and residence are
  // changed on the child's page (onOpenNucleus), whose roles, home and moves they depend on.
  includeChildren?: boolean;
  allPermissions?: Record<string, PermissionSet>;
  onOpenNucleus?: (name: string) => void;
  // Switches the page to "This neighbourhood only", where this nucleus's roles for anyone listed are changed.
  onShowOwn?: () => void;
  isHome: boolean;
  permissions: PermissionSet;
  refreshKey: number;
  // Called with the roles that were written here (even after a partial failure), so the page can
  // re-read those name lists.
  onRolesChanged: (roles: string[]) => void;
  // Called after anything here that may change who the nucleus's members (or residents) are: a save, a hide or an
  // unhide, so the page can re-read its member count.
  onPeopleChanged: () => void;
}

const POLL_MS = 10_000;

export default function PeopleCard({ nucleus, includeChildren = false, allPermissions, onOpenNucleus, onShowOwn, isHome, permissions, refreshKey, onRolesChanged, onPeopleChanged }: Props) {
  const [rows, setRows] = useState<PersonRow[] | null>(null);
  const [moves, setMoves] = useState<Moves>({ here: null, out: null, srpAt: null });
  const [loadError, setLoadError] = useState('');
  const [filter, setFilter] = useState('all');
  const [age, setAge] = useState<'all' | AgeCategory>('all');
  const [search, setSearch] = useState('');
  // By name, or grouped by street and building (stage 4a).
  const [sortBy, setSortBy] = useState<'name' | 'address'>('name');
  const [book, setBook] = useState<AddressBook>({ streets: [], buildings: [] });
  const [editing, setEditing] = useState<Editing | null>(null);
  const [ticked, setTicked] = useState<string[]>([]);
  const [resident, setResident] = useState(false);
  const [pendingMove, setPendingMove] = useState<PendingMove | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [cardError, setCardError] = useState('');
  const [adding, setAdding] = useState(false);
  const [reloads, setReloads] = useState(0);
  const [details, setDetails] = useState<Details | null>(null);
  // The open "Hide…" confirm (its reason as typed), and a Hide/Unhide error, for the open person.
  const [hideConfirm, setHideConfirm] = useState<HideConfirm | null>(null);
  const [activitiesOpen, setActivitiesOpen] = useState(false);
  const [courseOpen, setCourseOpen] = useState<string | null>(null);
  const [fullListFor, setFullListFor] = useState<string | null>(null);
  const [hideError, setHideError] = useState('');
  // The open person's "Edit details" screen is showing.
  // The person whose "Edit details" screen is open, as they were when it opened: the screen stays open even if they
  // drop off the list meanwhile (#173), e.g. someone else hides them.
  const [detailsFor, setDetailsFor] = useState<{ id: string; nucleus: string; inSrp: boolean; householdSize: number } | null>(null);

  useEffect(() => {
    let live = true;
    fetchPeople(nucleus, includeChildren)
      .then(data => {
        if (live) { setRows(data.people); setMoves(data.move ?? { here: null, out: null, srpAt: null }); setBook(data.addressBook ?? { streets: [], buildings: [] }); setLoadError(''); }
      })
      .catch((e: unknown) => { if (live) setLoadError(e instanceof Error ? e.message : String(e)); });
    return () => { live = false; };
  }, [nucleus, includeChildren, refreshKey, reloads]);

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

  function startEdit(e: Editing) {
    if (saving) return;
    editingId.current = e.id;
    setEditing(e);
    setTicked(e.roles);
    setResident(e.isResident);
    setPendingMove(null);
    setSaveError('');
    setCardError('');
    setHideConfirm(null);
    setHideError('');
    setActivitiesOpen(false);
    setCourseOpen(null);
    setDetailsFor(null);
    setAdding(false);
    // Read details on each open; a new person isn't one of this nucleus's people yet, so has none here.
    if (e.isNew) { setDetails(null); return; }
    setDetails({ personId: e.id, status: 'loading' });
    loadDetails(e.id);
  }

  async function loadDetails(personId: string) {
    const request = ++detailsRequest.current;
    const next = await fetchDetails(nucleusOf(personId), personId);
    // Drop the answer if the panel has closed or switched to someone else meanwhile.
    if (editingId.current === personId && detailsRequest.current === request) setDetails(next);
  }

  function close() {
    editingId.current = null;
    setEditing(null);
  }

  // The nucleus a person's row belongs to, and the rights there (#189).
  const nucleusOf = (personId: string) => rows?.find(r => r.id === personId)?.nucleus ?? nucleus;
  const fromChild = (personId: string) => nucleusOf(personId) !== nucleus;
  const permissionsOf = (personId: string) => (fromChild(personId) && allPermissions ? itemPermissions(nucleusOf(personId), allPermissions) : permissions);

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

  async function save(target: Editing) {
    const changed = editorRoles(target).filter(role =>
      canEditRole(permissions, role) && target.roles.includes(role) !== ticked.includes(role));
    const moveWanted = resident !== target.isResident;
    if (!moveWanted && changed.length === 0 && !target.unhideFirst) { close(); return; }

    for (const role of changed) {
      if (!SINGLE_ROLES.includes(role) || !ticked.includes(role)) continue;
      const current = (rows ?? []).find(r => r.id !== target.id && r.roles.includes(role));
      if (current && !window.confirm(`This replaces ${current.name} as ${roleLabel(role).label.toLowerCase()}.`)) return;
    }

    if (target.unhideFirst) {
      // Picked while hidden through "+ Add": unhide first; if that fails, write nothing.
      setSaving(true);
      setSaveError('');
      try {
        await postHide(nucleus, target.id, false);
      } catch (e: unknown) {
        if (editingId.current === target.id) setSaveError(e instanceof Error ? e.message : String(e));
        return;
      } finally {
        setSaving(false);
      }
      // Show them as unhidden at once (and under All, so their open row stays in view), then re-read.
      setRows(rs => rs && rs.map(r => r.id === target.id ? { ...r, hidden: false, hide: null } : r));
      setFilter(f => f === 'hidden' ? 'all' : f);
      setReloads(n => n + 1);
      onPeopleChanged();
      if (target.roles.length > 0) onRolesChanged(target.roles);
      if (editingId.current !== target.id) return;
      target = { ...target, unhideFirst: false };
      setEditing(target);
    }

    if (moveWanted) {
      // Ask first: where they go, and whether they keep their roles where they are leaving.
      setSaveError('');
      if (target.isResident && moves.out) {
        setPendingMove({
          personId: target.id, kind: 'out', to: moves.out, oldNucleus: nucleus, oldName: moves.here?.name ?? nucleus,
          oldRoles: ticked.filter(r => canEditRole(permissions, r)), keep: true,
        });
      } else if (!target.isResident && moves.here) {
        const old = target.homeNucleus && target.homeNucleus !== nucleus ? target.homeNucleus : null;
        setSaving(true);
        const oldRoles = old ? await rolesAt(old, target.id) : [];
        setSaving(false);
        // Drop the answer if the person switched to someone else while we were asking.
        if (editingId.current !== target.id) return;
        setPendingMove({ personId: target.id, kind: 'in', to: moves.here, oldNucleus: old, oldName: old ?? '', oldRoles, keep: true });
      }
      return;
    }
    await finish(target, null);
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
      close();
      setPendingMove(null);
    } catch (e: unknown) {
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

  // Hide (with an optional reason) or unhide the open person, then close the panel and re-read.
  async function setHidden(target: Editing, hidden: boolean, reason?: string) {
    const held = rows?.find(r => r.id === target.id)?.roles ?? [];
    setSaving(true);
    setHideError('');
    try {
      const person = await postHide(nucleusOf(target.id), target.id, hidden, reason?.trim() || undefined);
      // The name leaves (or returns to) the list as the panel closes; the re-read below confirms it.
      setRows(rs => rs && applyHide(rs, person));
      if (editingId.current === target.id) close();
      setHideConfirm(null);
      // Hidden role holders drop out of the page's name lists (and come back on unhide).
      if (held.length > 0) onRolesChanged(held);
    } catch (e: unknown) {
      if (editingId.current === target.id) setHideError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
      setReloads(n => n + 1);
      onPeopleChanged();
    }
  }

  // Only a first load that fails replaces the card. A failed re-read keeps the list, with a note above it.
  if (!rows) {
    return loadError
      ? <div style={{ fontSize: 13, color: '#c53030' }}>{loadError}</div>
      : <div style={{ fontSize: 13, color: '#718096' }}>Loading people…</div>;
  }

  const filters = peopleFilters(rows, isHome);
  const activeFilter = filters.some(f => f.key === filter) ? filter : 'all';
  // Sorting by first name until the owner decides what sort they want (2026-11-21).
  const shown = sortPeople(filterPeople(rows, activeFilter, search, age), 'first');

  const editor = (e: Editing) => (
    <PersonEditor e={e} isHome={isHome} permissions={permissions} roles={editorRoles(e)} residentEnabled={residentEnabled(e)}
      resident={resident} setResident={setResident} ticked={ticked} setTicked={setTicked}
      pendingMove={pendingMove} setPendingMove={setPendingMove} srpAt={moves.srpAt}
      saving={saving} saveError={saveError} close={close} save={save} finish={finish} />
  );

  // Nothing until details arrive; a 404 stays silent.
  const detailsState = (personId: string): DetailsState => {
    if (!details || details.personId !== personId || details.status === 'none') return null;
    if (details.status === 'loading') return { status: 'loading' };
    if (details.status === 'error' || !details.details) return { status: 'error', error: details.error || "Couldn't load details" };
    return { status: 'ready', view: personDetailsView(details.details) };
  };

  // The row whose full activity list is open.
  const fullListRow = fullListFor ? rows.find(r => r.id === fullListFor) : undefined;

  // The panel under an existing person's row: details when permitted, activities, the editor or a Close
  // button, then (for editors) Hide or Unhide. Close is off while a save, hide or unhide is in flight, so a refusal's
  // message can't be dropped unseen (#356).
  // The open person: the shared PersonPanel (same look as the admin Roles card). Its header replaces the
  // row's name, stays at the top of the list while the panel scrolls, and closes the panel on click.
  const heldDetail = (r: PersonRow) => {
    const note = syncNote(r.placeSync);
    return note?.tone === 'held' ? <div style={{ fontSize: 13, color: '#744210' }}>{note.detail}</div> : null;
  };
  const panel = (e: Editing, r: PersonRow) => (
    <PersonPanel name={r.name} nameExtra={<><PersonSrpDot inSrp={r.inSrp} /><ChildTag page={nucleus} row={r} /></>} details={detailsState(e.id)}
      action={<RoleMarks row={r} isHome={isHome} />} onHeaderClick={!saving ? close : undefined}>
      {heldDetail(r)}
      {details?.personId === e.id && details.status === 'ok' && details.details?.canEdit && (
        <div style={{ alignSelf: 'flex-start' }}>
          <button type="button" disabled={saving} onClick={() => setDetailsFor({ id: r.id, nucleus: nucleusOf(r.id), inSrp: r.inSrp, householdSize: r.household?.size ?? 0 })} style={btn('white', '#3182ce', '#bee3f8')}>Edit details</button>
        </div>
      )}
      <ActivitiesSection individualId={e.id} inSrp={r.inSrp} participation={rows?.find(x => x.id === e.id)?.participation ?? []}
        activitiesOpen={activitiesOpen} setActivitiesOpen={setActivitiesOpen}
        courseOpen={courseOpen} setCourseOpen={setCourseOpen} openFullList={() => setFullListFor(e.id)} />
      {fromChild(e.id) ? (
        <div className="pd-section" style={{ alignItems: 'flex-start' }}>
          <div className="pd-section-label">Lives in {nucleusOf(e.id)}</div>
          <div style={{ fontSize: 13, color: '#4a5568' }}>
            To change their roles or residence here, choose &ldquo;This neighbourhood only&rdquo;. For {nucleusOf(e.id)}, open its page.
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {onShowOwn && <button type="button" onClick={onShowOwn} style={btn('white', '#3182ce', '#bee3f8')}>This neighbourhood only</button>}
            {onOpenNucleus && <button type="button" onClick={() => onOpenNucleus(nucleusOf(e.id))} style={btn('white', '#3182ce', '#bee3f8')}>Open {nucleusOf(e.id)}</button>}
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
      <HideSection e={e} row={rows?.find(x => x.id === e.id)} canWrite={permissionsOf(e.id).canWrite} nucleus={nucleusOf(e.id)} saving={saving}
        pendingMove={pendingMove} hideConfirm={hideConfirm} setHideConfirm={setHideConfirm}
        hideError={hideError} setHideError={setHideError} setHidden={setHidden} />
    </PersonPanel>
  );

  return (
    <div>
      {loadError && (
        <div role="alert" style={{ fontSize: 13, color: '#c53030', marginBottom: 8, display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <span>Couldn&apos;t refresh this list: {loadError}</span>
          <button type="button" onClick={() => setReloads(n => n + 1)} style={btn('white', '#4a5568', '#cbd5e0')}>Try again</button>
        </div>
      )}
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 8, flexWrap: 'wrap' }}>
        <select value={activeFilter} onChange={e => setFilter(e.target.value)} aria-label="Filter people" style={{ width: 'auto' }}>
          {filters.map(f => <option key={f.key} value={f.key}>{f.label}</option>)}
        </select>
        <select value={age} onChange={e => setAge(e.target.value as 'all' | AgeCategory)} aria-label="Filter by age" style={{ width: 'auto' }}>
          {AGE_FILTERS.map(f => <option key={f.key} value={f.key}>{f.label}</option>)}
        </select>
        <select value={sortBy} onChange={e => setSortBy(e.target.value as 'name' | 'address')} aria-label="Sort people" style={{ width: 'auto' }}>
          <option value="name">By name</option>
          <option value="address">By address</option>
        </select>
        <input type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search names…" aria-label="Search names" style={{ flex: 1, minWidth: 120 }} />
        {canAdd && (
          <button type="button" disabled={saving} onClick={() => { setAdding(a => !a); close(); }} style={btn('#3182ce', 'white')}>+ Add</button>
        )}
      </div>

      {cardError && <div style={{ fontSize: 12, color: '#c53030', marginBottom: 6 }}>{cardError}</div>}
      {adding && (
        <PersonSearch
          nucleus={nucleus}
          hiddenIds={rows.filter(r => r.hidden).map(r => r.id)}
          onCancel={() => setAdding(false)}
          onPick={p => {
            // A child neighbourhood's person (on a parent page, #189) is someone new here: the editor sets roles here.
            const existing = rows.find(r => r.id === p.id && (r.nucleus ?? nucleus) === nucleus);
            // Their row must be visible for its editor to show (a hidden person's only under Hidden).
            if (existing) { setFilter(existing.hidden ? 'hidden' : 'all'); setAge('all'); setSearch(''); }
            startEdit(existing
              ? { ...fromRow(existing), unhideFirst: existing.hidden }
              : { id: p.id, name: p.name, roles: [], isResident: false, isNew: true, placePath: p.place, homeNucleus: p.homeNucleus, unhideFirst: false, household: p.household });
          }}
        />
      )}
      {editing?.isNew && (
        <div style={{ border: '1px solid #e2e8f0', borderRadius: 6, padding: '6px 10px', marginBottom: 8 }}>
          <div style={{ fontWeight: 600, fontSize: 14 }}>{editing.name}</div>
          {editing.placePath && <div style={{ fontSize: 12, color: '#718096' }}>{editing.placePath}</div>}
          {editor(editing)}
        </div>
      )}

      {rows.length === 0 ? (
        <div style={{ fontSize: 13, color: '#718096' }}>No one is connected to this nucleus yet.</div>
      ) : (
        <div style={{ maxHeight: 360, overflowY: 'auto' }}>
          {(sortBy === 'address' ? groupByAddress(shown, book) : [{ key: 'all', title: '', rows: shown }] as AddressGroup<PersonRow>[]).map(g => (
            <div key={g.key}>
              {g.title && <div style={{ fontSize: 12, fontWeight: 700, color: '#4a5568', background: '#f7fafc', padding: '4px 6px', marginTop: 4 }}>{g.title}</div>}
              {g.rows.map(r => {
                const note = syncNote(r.placeSync);
                const open = editing && !editing.isNew && editing.id === r.id ? editing : null;
                return (
                  <div key={r.id} style={{ borderBottom: '1px solid #f7fafc', padding: '6px 0' }}>
                    {!open && (
                      <div onClick={!saving ? () => startEdit(fromRow(r)) : undefined}
                        style={{ display: 'flex', alignItems: 'center', gap: 14, cursor: 'pointer' }}>
                        <span style={{ fontSize: 14 }}>{r.name}<PersonSrpDot inSrp={r.inSrp} /><ChildTag page={nucleus} row={r} /></span>
                        <RoleMarks row={r} isHome={isHome} />
                      </div>
                    )}
                    {note?.tone === 'error' && <div style={{ fontSize: 12, color: '#c53030' }}>{note.text}</div>}
                    {note?.tone === 'held' && !open && <div style={{ fontSize: 12, color: '#744210' }}>{note.text}</div>}
                    {open && panel(open, r)}
                  </div>
                );
              })}
            </div>
          ))}
          {shown.length === 0 && <div style={{ fontSize: 13, color: '#718096' }}>No matches.</div>}
        </div>
      )}
      {/* Outside the scrolling list, so it stays put (owner, 2026-11-21). */}
      {rows.length > 0 && (
        <div style={{ fontSize: 12, color: '#718096', borderTop: '1px solid #e2e8f0', paddingTop: 4, marginTop: 2 }}>
          {peopleCountLabel(shown.length, rows.filter(r => r.hidden === (activeFilter === 'hidden')).length, activeFilter === 'hidden')}
        </div>
      )}
      {fullListRow && <FullListDialog name={fullListRow.name} participation={fullListRow.participation} close={() => setFullListFor(null)} />}
      {/* Outside the list, so a changed name that no longer matches the search doesn't close it. */}
      {detailsFor && details?.personId === detailsFor.id && details.details && (
        <PersonDetailsEditor nucleus={detailsFor.nucleus} details={details.details} inSrp={detailsFor.inSrp} householdSize={detailsFor.householdSize} addressBook={book}
          onClose={() => setDetailsFor(null)}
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
