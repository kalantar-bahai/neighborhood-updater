'use client';

import React, { useState } from 'react';
import { NucleusSummary } from '@/types';
import NucleusListRow from './NucleusListRow';
import NucleusGroup, { type AddChild, type OpenState } from './NucleusGroup';
import AddHere from './AddHere';
import { localityPreset, type CreatePreset } from '@/lib/createPreset';
import { childTree, localityRoot, type ChildNode } from '@/lib/children';
import PageHeader, { HeaderButton } from './PageHeader';
import { searchNuclei } from '@/lib/nucleusSearch';
import { addressHitLine } from '@/lib/addressSearch';
import { useAddressSearch } from './useAddressSearch';
import { usePeopleSearch } from './usePeopleSearch';
import { PersonPopup } from './PersonPopup';
import { PEOPLE_FIRST, PEOPLE_MORE, personHit } from '@/lib/personSearch';

interface Props {
  rows: NucleusSummary[];
  email: string;
  onSelect: (name: string) => void;
  // Which clusters, localities and parent bars are open; kept by AppClient so coming back to the list finds
  // them as they were (owner, 2026-11-27).
  openState: OpenState;
  onAdd?: () => void;
  // "+ Add" on the cluster, locality and parent bars, in clusters the user can create in (owner, 2026-11-27).
  canCreateIn: (cluster: string) => boolean;
  onAddIn: (preset: CreatePreset) => void;
  addChild: AddChild;
  onAdmin?: () => void;
}

function nucleusCountLabel(rowsIn: NucleusSummary[]): string {
  return `${rowsIn.length} nucle${rowsIn.length !== 1 ? 'i' : 'us'}`;
}

export default function Picker({ rows, email, onSelect, openState, onAdd, canCreateIn, onAddIn, addChild, onAdmin }: Props) {
  // Search by part of a name (owner, 2026-11-28). While it has text, a flat list of matches replaces the groups.
  const [query, setQuery] = useState('');
  const searching = query.trim() !== '';
  const matches = searchNuclei(rows, query);
  // Addresses too (#203): which nucleus an address is in, across the clusters of the user's nuclei.
  const clusters = [...new Set(rows.map(r => r.cluster).filter(Boolean))].sort();
  const addressResult = useAddressSearch(query, clusters);
  const addressQuery = query.trim();
  const addressHits = addressResult.forQuery === addressQuery ? addressResult.hits : null;
  // People too (#220): only those the user may open, a few first, then "More" for this search.
  const [moreFor, setMoreFor] = useState('');
  const peopleLimit = moreFor === addressQuery ? PEOPLE_MORE : PEOPLE_FIRST;
  const peopleResult = usePeopleSearch(query, peopleLimit);
  const peopleShown = peopleResult.forQuery === addressQuery ? peopleResult : null;
  const [openPerson, setOpenPerson] = useState<{ id: string; name: string; nucleus: string | null; householdSize: number } | null>(null);

  function toggle(key: string) { openState.onOpenChange(key, !openState.open[key]); }

  // A nucleus with no parent is a row, or a bar over its children (any depth, see childTree). Children whose
  // parent isn't in this bucket keep a bar named after that parent, which can't be opened from here.
  function renderClusterContent(clusterRows: NucleusSummary[], keyPrefix: string) {
    const names = new Set(clusterRows.map(r => r.nucleus));
    const entries: Array<{ name: string; row?: NucleusSummary; nodes: ChildNode[] }> = [];
    clusterRows.forEach(r => {
      if (!(r.parentNucleus || '').trim()) entries.push({ name: r.nucleus, row: r, nodes: childTree(clusterRows, r.nucleus) });
    });
    new Set(clusterRows.map(r => (r.parentNucleus || '').trim()).filter(p => p && !names.has(p)))
      .forEach(p => entries.push({ name: p, nodes: childTree(clusterRows, p) }));
    entries.sort((x, y) => x.name.localeCompare(y.name));
    return entries.map(e => e.row && e.nodes.length === 0
      ? <NucleusListRow key={e.name} r={e.row} isPocket={false} onSelect={onSelect} addChild={addChild} />
      : <NucleusGroup key={e.name} label={e.name} row={e.row} nodes={e.nodes} onSelect={onSelect} openState={openState} keyPrefix={keyPrefix} addChild={addChild} />);
  }

  // New locality level, 2026-10-08, sitting between Cluster and the existing
  // parent/pocket nesting above: no-locality nuclei first, then real localities
  // alphabetically. A pocket buckets under its topmost parent's locality, not its
  // own -- cluster-notebook recommends a pocket have no locality at all (it's meant
  // to be covered by the parent's), so bucketing it by its own locality would split
  // it from the very parent it's supposed to nest under. Falls back to the pocket's
  // own locality if the parent isn't found in this same cluster (shouldn't happen
  // for real data).
  function renderLocalityGroups(clusterRows: NucleusSummary[], keyPrefix: string, clusterName: string) {
    // The top of a child's chain (any depth), so grandchildren bucket with the nucleus they nest under; below an Area,
    // each neighbourhood stays in its own locality (#199).
    function effectiveLocality(r: NucleusSummary): string {
      return (localityRoot(clusterRows, r).locality || '').trim();
    }

    const localityOrder: string[] = [];
    const localityMap: Record<string, NucleusSummary[]> = {};
    clusterRows.forEach(r => {
      const loc = effectiveLocality(r);
      if (!localityMap[loc]) { localityMap[loc] = []; localityOrder.push(loc); }
      localityMap[loc].push(r);
    });
    localityOrder.sort((a, b) => {
      if (a === '' || b === '') return a === b ? 0 : (a === '' ? -1 : 1);
      return a.localeCompare(b);
    });
    // Same reasoning as the single-cluster case above -- one locality bucket
    // (very likely in practice: every nucleus with no locality set lands in one
    // "(No Locality)" bucket) shouldn't need a click to reveal, since there's
    // nothing to filter between.
    const isSingleLocality = localityOrder.length === 1;

    return localityOrder.map(loc => {
      const localityRows = localityMap[loc];
      const localityKey = `${keyPrefix}__loc_${loc || '(none)'}`;
      const isOpen = isSingleLocality || !!openState.open[localityKey];
      return (
        <div key={localityKey}>
          <div
            className="cluster-header"
            onClick={isSingleLocality ? undefined : () => toggle(localityKey)}
            style={isSingleLocality ? { paddingLeft: 20, cursor: 'default' } : { paddingLeft: 20 }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              {!isSingleLocality && <span className={`cluster-arrow${isOpen ? ' open' : ''}`}>▶</span>}
              <span className="cluster-name">{loc || '(No Locality)'}</span>
              {/* No "+ Add" on "(No Locality)": the form needs a locality. */}
              {loc && canCreateIn(clusterName) && (
                <AddHere where={loc} onClick={() => onAddIn(localityPreset(rows, clusterName, loc))} />
              )}
            </div>
            <span className="cluster-count">{nucleusCountLabel(localityRows)}</span>
          </div>
          <div className={`cluster-rows${isOpen ? ' open' : ''}`}>
            {renderClusterContent(localityRows, localityKey)}
          </div>
        </div>
      );
    });
  }

  // Build grouping → cluster → rows hierarchy
  const groupingOrder: string[] = [];
  const groupingMap: Record<string, { clusterOrder: string[]; clusterMap: Record<string, NucleusSummary[]> }> = {};

  rows.forEach(r => {
    const g = (r.grouping || '').trim() || 'Unspecified';
    const c = (r.cluster || '').trim() || 'Unspecified';
    if (!groupingMap[g]) { groupingMap[g] = { clusterOrder: [], clusterMap: {} }; groupingOrder.push(g); }
    const gEntry = groupingMap[g];
    if (!gEntry.clusterMap[c]) { gEntry.clusterMap[c] = []; gEntry.clusterOrder.push(c); }
    gEntry.clusterMap[c].push(r);
  });

  groupingOrder.sort((a, b) => a.localeCompare(b));
  Object.values(groupingMap).forEach(g => {
    g.clusterOrder.sort((a, b) => a.localeCompare(b));
    Object.values(g.clusterMap).forEach(arr => arr.sort((a, b) => a.nucleus.localeCompare(b.nucleus)));
  });

  // Separate from the cluster-level change below -- grouping is its own, pre-
  // existing concept (unaffected by that change), and keeps its existing "don't
  // bother labeling it when there's only one" behavior.
  const isSingleGrouping = new Set(rows.map(r => (r.grouping || '').trim())).size <= 1;
  // With cluster bars now always rendered (see below), the common single-cluster
  // case (cluster-notebook deployments are one cluster each by design) would
  // otherwise start collapsed behind an extra, pointless click -- collapsing the
  // only option filters nothing. So a single cluster renders as a plain,
  // non-interactive summary bar, always open; multiple clusters keep the
  // existing click-to-expand behavior, collapsed by default.
  const isSingleCluster = new Set(rows.map(r => (r.cluster || '').trim())).size <= 1;

  return (
    <div className="picker-container">
      <PageHeader title="My Nuclei" sub={email}>
        {onAdd && <HeaderButton onClick={onAdd}>+ Add</HeaderButton>}
        {onAdmin && <HeaderButton onClick={onAdmin}>Admin</HeaderButton>}
      </PageHeader>

      <div style={{ padding: '8px 0' }}>
        <input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Search nuclei or addresses…" aria-label="Search nuclei"
          style={{ width: '100%', boxSizing: 'border-box', minHeight: 44, padding: '6px 10px', border: '1px solid #e2e8f0', borderRadius: 6, fontSize: 16 }} />
      </div>

      {searching && (
        <div>
          {matches.map(r => <NucleusListRow key={r.nucleus} r={r} isPocket={false} onSelect={onSelect} addChild={addChild} showLocality />)}
          <div style={{ fontSize: 12, color: '#718096', padding: '6px 4px' }}>
            {matches.length === 0 ? 'No nucleus matches.' : matches.length === 1 ? '1 nucleus' : `${matches.length} nuclei`}
          </div>
          {addressQuery.length >= 2 && (
            <div aria-live="polite">
              <div style={{ fontSize: 12, fontWeight: 700, color: '#4a5568', padding: '8px 4px 4px' }}>People</div>
              {peopleShown === null && <div style={{ fontSize: 12, color: '#718096', padding: '2px 4px' }}>Searching people…</div>}
              {peopleShown?.failed && <div style={{ fontSize: 12, color: '#c53030', padding: '2px 4px' }}>Couldn&apos;t search people.</div>}
              {peopleShown && !peopleShown.failed && peopleShown.people.length === 0 && <div style={{ fontSize: 12, color: '#718096', padding: '2px 4px' }}>No person matches.</div>}
              {peopleShown?.people.map(m => {
                const hit = personHit(m);
                return (
                  <button key={hit.id} type="button" className="picker-item" style={{ display: 'block', width: '100%', textAlign: 'left', font: 'inherit', minWidth: 0 }}
                    onClick={() => setOpenPerson({ id: hit.id, name: hit.name, nucleus: hit.nucleus, householdSize: m.individual.household?.size ?? 0 })}>
                    <span style={{ display: 'block', fontSize: 14, color: '#2d3748' }}>{hit.name}</span>
                    <span style={{ display: 'block', fontSize: 12, color: '#718096', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>→ {hit.where}</span>
                  </button>
                );
              })}
              {peopleShown?.more && peopleShown.limit < PEOPLE_MORE && (
                <button type="button" onClick={() => setMoreFor(addressQuery)}
                  style={{ background: 'none', border: 'none', padding: '6px 4px', fontSize: 13, color: '#2b6cb0', cursor: 'pointer' }}>More</button>
              )}
            </div>
          )}
          {addressQuery.length >= 2 && (
            <div aria-live="polite">
              <div style={{ fontSize: 12, fontWeight: 700, color: '#4a5568', padding: '8px 4px 4px' }}>Addresses</div>
              {addressHits === null && !addressResult.failed && <div style={{ fontSize: 12, color: '#718096', padding: '2px 4px' }}>Searching addresses…</div>}
              {addressResult.failed && addressResult.forQuery === addressQuery && <div style={{ fontSize: 12, color: '#c53030', padding: '2px 4px' }}>Couldn&apos;t search addresses.</div>}
              {addressHits?.length === 0 && !addressResult.failed && <div style={{ fontSize: 12, color: '#718096', padding: '2px 4px' }}>No address matches.</div>}
              {addressHits?.map(h => {
                const line = addressHitLine(h);
                const body = (
                  <>
                    <span style={{ display: 'block', fontSize: 14, color: '#2d3748' }}>{line.address}</span>
                    <span style={{ display: 'block', fontSize: 12, color: '#718096', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>→ {line.target}</span>
                  </>
                );
                return line.nucleus
                  ? <button key={`${h.address}|${line.nucleus}`} type="button" className="picker-item" onClick={() => onSelect(line.nucleus!)}
                      style={{ display: 'block', width: '100%', textAlign: 'left', font: 'inherit', minWidth: 0 }}>{body}</button>
                  : <div key={`${h.address}|-|${h.placeName}`} className="picker-item" style={{ display: 'block', cursor: 'default', minWidth: 0 }}>{body}</div>;
              })}
            </div>
          )}
        </div>
      )}

      {openPerson && (
        <PersonPopup person={openPerson} onClose={() => setOpenPerson(null)} onOpenNucleus={name => { setOpenPerson(null); onSelect(name); }} />
      )}

      {!searching && groupingOrder.map(gName => {
        const gEntry = groupingMap[gName];
        return (
          <div key={gName}>
            {/* Cluster bars always show, even with only one cluster (the common case: cluster-notebook
                deployments are one cluster each by design). */}
            {!isSingleGrouping && <div className="grouping-label">{gName}</div>}
            {gEntry.clusterOrder.map(clusterName => {
              const clusterRows = gEntry.clusterMap[clusterName];
              const clusterKey = `${gName}__${clusterName}`;
              const isClusterOpen = isSingleCluster || !!openState.open[clusterKey];

              return (
                <div key={clusterKey}>
                  <div
                    className="cluster-header"
                    onClick={isSingleCluster ? undefined : () => toggle(clusterKey)}
                    style={isSingleCluster ? { cursor: 'default' } : undefined}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      {!isSingleCluster && <span className={`cluster-arrow${isClusterOpen ? ' open' : ''}`}>▶</span>}
                      <span className="cluster-name">{clusterName}</span>
                      {canCreateIn(clusterName) && <AddHere where={clusterName} onClick={() => onAddIn({ cluster: clusterName })} />}
                    </div>
                    <span className="cluster-count">{nucleusCountLabel(clusterRows)}</span>
                  </div>

                  <div className={`cluster-rows${isClusterOpen ? ' open' : ''}`}>
                    {renderLocalityGroups(clusterRows, clusterKey, clusterName)}
                  </div>
                </div>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}
