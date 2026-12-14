'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { AdminListPerson, AdminPeopleListPage, AdminPlace, PersonSummary } from '@/lib/clusterNotebook';
import { adminRead } from '@/lib/apiClient';
import { accountFilterOptions, listParams, placeFilterOptions, placesUnder, relist, roleFilterOptions, rolesLine } from '@/lib/adminRolesList';
import { individualDisplayName } from '@/lib/personName';
import { PeopleListBar, PeopleListCount, PeopleListRow, PeopleListScroll } from '../people/PeopleList';
import { AddPersonButton } from '../people/AddPersonButton';

// Admin → Roles: the cluster's people as a list, like a nucleus's People card and built from the same parts
// (owner, 2026-12-12): Role and Place filters with the name search on top, each person with their roles and where
// they're held, the total at the bottom, "See more" for the next page. A tap picks them (onPick). The card keeps this
// mounted while someone is open (hidden), so going back finds the same filters, search and scroll position.
// A name nobody matches: "Add “name”…" (Q195), unless the filters hide someone with that name; then say so first.
type Picked = { individual: PersonSummary };
// isNew: just made with Add person (the list doesn't have them yet).
const SEARCH_DELAY = 300;

// active: read nothing until the card has been opened. version: goes up when something changed while a person was open;
// the list is then read again, as many as were loaded, and the scroll put back. row: draws each person instead of the
// plain row (Test Roles), given their roles line.
// open: the person open in the list (Test Roles), shown in place of their row, or above the list when their row isn't
// loaded (just added, on a later page, or no longer matching). leave: asked before a filter or the search changes while
// someone is open; false keeps everything as it is. access (Test Roles): the account filter, email search, and with no
// search only people with a role, an account or an invitation (listParams).
export type ListRow = (p: AdminListPerson, ctx: { roles: React.ReactNode }) => React.ReactNode;
export default function RolesList({ cluster, hidden, active, version, onPick, row, open, leave, access = false }: {
  cluster: string; hidden: boolean; active: boolean; version: number; onPick: (p: Picked, isNew: boolean) => void; row?: ListRow;
  open?: { id: string; top: boolean; panel: React.ReactNode } | null; leave?: () => boolean; access?: boolean;
}) {
  const [role, setRoleNow] = useState('all');
  const [place, setPlaceNow] = useState('all');
  const [account, setAccountNow] = useState('all');
  const [search, setSearchNow] = useState('');
  const guarded = <T,>(set: (v: T) => void) => (v: T) => { if (!leave || leave()) set(v); };
  const setRole = guarded(setRoleNow);
  const setPlace = guarded(setPlaceNow);
  const setAccount = guarded(setAccountNow);
  const setSearch = guarded(setSearchNow);
  const [query, setQuery] = useState('');
  const [list, setList] = useState<{ key: string; page: AdminPeopleListPage } | null>(null);
  const [roleKeys, setRoleKeys] = useState<string[]>([]);
  const [places, setPlaces] = useState<AdminPlace[]>([]);
  const [error, setError] = useState('');
  const [more, setMore] = useState(false);
  // Bumped to read the first page again (See more's starting person no longer matches).
  const [reload, setReload] = useState(0);
  const scroll = useRef<HTMLDivElement | null>(null);
  const scrollTop = useRef(0);

  // The name search settles before it asks.
  useEffect(() => {
    const t = setTimeout(() => setQuery(search.trim()), SEARCH_DELAY);
    return () => clearTimeout(t);
  }, [search]);

  // The places Admin already reads, for the Place filter.
  useEffect(() => {
    let live = true;
    void adminRead(`/api/admin/places?cluster=${encodeURIComponent(cluster)}`, "Couldn't load places").then(({ data }) => {
      if (live && data?.places) setPlaces(data.places);
    });
    return () => { live = false; };
  }, [cluster]);

  const params = (after?: string | null) => listParams({ cluster, query, role, place, account }, access, after);
  const key = params().toString();
  // How many are loaded, and the version last read, so a re-read after a change asks for as many (relist).
  const loaded = useRef(0);
  const readVersion = useRef(version);
  const restoreOnData = useRef(false);
  const keepRow = useRef<string | null>(null);
  const keepId = open && !open.top ? open.id : null;
  useEffect(() => { keepRow.current = keepId; });
  useEffect(() => {
    if (!active) return;
    let live = true;
    const again = readVersion.current !== version;
    readVersion.current = version;
    // A re-read keeps the list where it is now (a shown list; a hidden one keeps what pick() saved).
    if (again && scroll.current && scroll.current.clientHeight > 0) scrollTop.current = scroll.current.scrollTop;
    const { limit } = relist(again, loaded.current);
    void adminRead(`/api/admin/people-list?${key}${again ? `&limit=${limit}` : ''}`, "Couldn't load people").then(({ data, error }) => {
      if (!live) return;
      if (error) { setError(error); return; }
      setError('');
      // A re-read on the way back from a person: its rows put the scroll back once more when they arrive.
      restoreOnData.current = again;
      // The person open in place keeps their row through a re-read that leaves them out, so their panel stays put
      // (and nothing typed there is lost) until they're closed.
      const id = keepRow.current;
      setList(prev => {
        const at = id && again && prev?.key === key ? prev.page.people.findIndex(p => p.individual.id === id) : -1;
        if (at < 0 || data.people.some((p: AdminListPerson) => p.individual.id === id)) return { key, page: data };
        return { key, page: { ...data, people: [...data.people.slice(0, at), prev!.page.people[at], ...data.people.slice(at)] } };
      });
      setRoleKeys(data.roleKeys ?? []);
    });
    return () => { live = false; };
  }, [key, reload, active, version]);

  async function seeMore() {
    if (!list?.page.next) return;
    setMore(true);
    try {
      const res = await fetch(`/api/admin/people-list?${params(list.page.next)}`);
      const data = await res.json().catch(() => ({}));
      // The person the page continues from no longer matches (NOT_FOUND): start again from the first page (coordinator).
      if (res.status === 404) { setReload(n => n + 1); return; }
      if (!res.ok) { setError(data.error || "Couldn't load people"); return; }
      setList(l => (l && l.key === key ? { key, page: { ...data, people: [...l.page.people, ...data.people] } } : l));
    } catch {
      setError("Couldn't load people");
    } finally {
      setMore(false);
    }
  }

  const page = list?.key === key ? list.page : null;
  useEffect(() => { loaded.current = page?.people.length ?? 0; });
  // The scroll is put back only on the way back from a person: once when the list shows again, and once more when the
  // re-read after a change arrives. See more leaves it alone; a new filter or search starts at the top (review of #416).
  useLayoutEffect(() => {
    if (!hidden && scroll.current) scroll.current.scrollTop = scrollTop.current;
  }, [hidden]);
  useLayoutEffect(() => {
    if (!restoreOnData.current) return;
    restoreOnData.current = false;
    if (scroll.current) scroll.current.scrollTop = scrollTop.current;
  }, [list]);
  const shownKey = useRef(key);
  useLayoutEffect(() => {
    if (shownKey.current === key) return;
    shownKey.current = key;
    scrollTop.current = 0;
    if (scroll.current) scroll.current.scrollTop = 0;
  }, [key]);
  const pick = (p: Picked, isNew = false) => {
    scrollTop.current = scroll.current?.scrollTop ?? 0;
    onPick(p, isNew);
  };
  // The reason they match comes first in each row (review of #416).
  const first = { role: role !== 'all' && role !== 'none' ? role : undefined, places: place !== 'all' ? placesUnder(places, place) : undefined };
  // Only what the user chose: the involved default is not a filter, so it never alone makes "more match without the filters".
  const filtered = role !== 'all' || place !== 'all' || (access && account !== 'all');
  const inPlace = !!open && !open.top && !!page?.people.some(p => p.individual.id === open.id);
  const hiddenByFilters = filtered && query ? page?.hiddenByFilters ?? 0 : 0;
  return (
    <div style={hidden ? { display: 'none' } : undefined}>
      <PeopleListBar search={search} onSearch={setSearch} searchLabel={access ? 'Search names or email' : undefined}
        filters={[
          { label: 'Filter by role', value: role, options: roleFilterOptions(roleKeys), onChange: setRole },
          { label: 'Filter by place', value: place, options: placeFilterOptions(places), onChange: setPlace },
          ...(access ? [{ label: 'Filter by account', value: account, options: accountFilterOptions(), onChange: setAccount }] : []),
        ]} />
      {error && <div role="alert" style={{ fontSize: 13, color: '#c53030', marginBottom: 6 }}>{error}</div>}
      {open && !inPlace && <div style={{ marginBottom: 8 }}>{open.panel}</div>}
      <PeopleListScroll scrollRef={scroll}>
        {!page && !error && <div style={{ fontSize: 13, color: '#718096' }}>Loading…</div>}
        {page?.people.map(p => {
          const roles = p.roles.length > 0 && <RolesLine line={rolesLine(p.roles, first)} />;
          return (
            <div key={p.individual.id} style={{ borderBottom: '1px solid #f7fafc', padding: '6px 0' }}>
              {inPlace && open.id === p.individual.id ? open.panel : row ? row(p, { roles }) : <PeopleListRow name={individualDisplayName(p.individual)} inSrp={p.individual.inSrp} onPick={() => pick({ individual: p.individual })} second={roles} />}
            </div>
          );
        })}
        {page && page.people.length === 0 && <div style={{ fontSize: 13, color: '#718096' }}>No matches.</div>}
        {page?.next && (
          <button type="button" disabled={more} onClick={() => void seeMore()}
            style={{ background: 'none', border: 'none', color: '#3182ce', fontSize: 13, cursor: 'pointer', minHeight: 40, padding: 0 }}>{more ? 'Loading…' : 'See more'}</button>
        )}
      </PeopleListScroll>
      {page && <PeopleListCount>{page.total === 1 ? '1 person' : `${page.total} people`}</PeopleListCount>}
      {/* Someone with this name hidden by the filters: say so, and clear them, before offering to add anyone. */}
      {hiddenByFilters > 0 ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', fontSize: 13, color: '#4a5568', marginTop: 6 }}>
          <span>{hiddenByFilters === 1 ? '1 more matches' : `${hiddenByFilters} more match`} without the filters.</span>
          <button type="button" onClick={() => { if (!leave || leave()) { setRoleNow('all'); setPlaceNow('all'); setAccountNow('all'); } }}
            style={{ background: 'none', border: 'none', color: '#3182ce', fontSize: 13, cursor: 'pointer', minHeight: 40, padding: 0 }}>Clear filters</button>
        </div>
      ) : page && query && (
        <AddPersonButton name={query} cluster={cluster}
          onPicked={p => pick({ individual: { id: p.id, firstName: p.name, familyName: null, middleNames: null, nickname: null, inSrp: p.inSrp, place: null, placeSync: null } as PersonSummary }, true)} />
      )}
    </div>
  );
}

// The roles shrink with "…"; "+N" never does (review of #416).
function RolesLine({ line }: { line: { text: string; more: number } }) {
  return (
    <div style={{ display: 'flex', gap: 4, fontSize: 12, color: '#4a5568', minWidth: 0 }}>
      <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0 }}>{line.text}</span>
      {line.more > 0 && <span style={{ flexShrink: 0 }}>· +{line.more}</span>}
    </div>
  );
}
