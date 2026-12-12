'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { AdminPeopleListPage, AdminPlace, PersonSummary } from '@/lib/clusterNotebook';
import { adminRead } from '@/lib/apiClient';
import { placeFilterOptions, roleFilterOptions, rolesLine } from '@/lib/adminRolesList';
import { individualDisplayName } from '@/lib/personName';
import { PeopleListBar, PeopleListCount, PeopleListRow, PeopleListScroll } from '../people/PeopleList';
import { AddPersonButton } from '../people/AddPersonButton';

// Admin → Roles: the cluster's people as a list, like a nucleus's People card and built from the same parts
// (owner, 2026-12-12): Role and Place filters with the name search on top, each person with their roles and where
// they're held, the total at the bottom, "See more" for the next page. A tap picks them (onPick). The card keeps this
// mounted while someone is open (hidden), so going back finds the same filters, search and scroll position.
// A name nobody matches: "Add “name”…" (Q195), unless the filters hide someone with that name; then say so first.
type Picked = { individual: PersonSummary };
const SEARCH_DELAY = 300;

export default function RolesList({ cluster, hidden, onPick }: { cluster: string; hidden: boolean; onPick: (p: Picked) => void }) {
  const [role, setRole] = useState('all');
  const [place, setPlace] = useState('all');
  const [search, setSearch] = useState('');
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

  const params = (after?: string | null) => {
    const q = new URLSearchParams({ cluster });
    if (query) q.set('search', query);
    if (role === 'none') q.set('noRole', '1'); else if (role !== 'all') q.set('role', role);
    if (place !== 'all') q.set('placeId', place);
    if (after) q.set('after', after);
    return q;
  };
  const key = params().toString();
  useEffect(() => {
    let live = true;
    void adminRead(`/api/admin/people-list?${key}`, "Couldn't load people").then(({ data, error }) => {
      if (!live) return;
      if (error) { setError(error); return; }
      setError('');
      setList({ key, page: data });
      setRoleKeys(data.roleKeys ?? []);
    });
    return () => { live = false; };
  }, [key, reload]);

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

  // Back from a person: the same place in the list.
  useLayoutEffect(() => {
    if (hidden) return;
    if (scroll.current) scroll.current.scrollTop = scrollTop.current;
  }, [hidden]);
  const pick = (p: Picked) => {
    scrollTop.current = scroll.current?.scrollTop ?? 0;
    onPick(p);
  };

  const page = list?.key === key ? list.page : null;
  const filtered = role !== 'all' || place !== 'all';
  const hiddenByFilters = filtered && query ? page?.hiddenByFilters ?? 0 : 0;
  return (
    <div style={hidden ? { display: 'none' } : undefined}>
      <PeopleListBar search={search} onSearch={setSearch}
        filters={[
          { label: 'Filter by role', value: role, options: roleFilterOptions(roleKeys), onChange: setRole },
          { label: 'Filter by place', value: place, options: placeFilterOptions(places), onChange: setPlace },
        ]} />
      {error && <div role="alert" style={{ fontSize: 13, color: '#c53030', marginBottom: 6 }}>{error}</div>}
      <PeopleListScroll scrollRef={scroll}>
        {!page && !error && <div style={{ fontSize: 13, color: '#718096' }}>Loading…</div>}
        {page?.people.map(p => (
          <div key={p.individual.id} style={{ borderBottom: '1px solid #f7fafc', padding: '6px 0' }}>
            <PeopleListRow name={individualDisplayName(p.individual)} inSrp={p.individual.inSrp} onPick={() => pick({ individual: p.individual })}
              second={p.roles.length > 0 && (
                <div style={{ fontSize: 12, color: '#4a5568', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{rolesLine(p.roles)}</div>
              )} />
          </div>
        ))}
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
          <button type="button" onClick={() => { setRole('all'); setPlace('all'); }}
            style={{ background: 'none', border: 'none', color: '#3182ce', fontSize: 13, cursor: 'pointer', minHeight: 40, padding: 0 }}>Clear filters</button>
        </div>
      ) : page && query && (
        <AddPersonButton name={query} cluster={cluster}
          onPicked={p => pick({ individual: { id: p.id, firstName: p.name, familyName: null, middleNames: null, nickname: null, inSrp: p.inSrp, place: null, placeSync: null } as PersonSummary })} />
      )}
    </div>
  );
}
