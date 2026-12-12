'use client';

import { PersonName } from './PersonName';
import React, { useState } from 'react';
import { NucleusSummary } from '@/types';
import NucleusListRow from './NucleusListRow';
import NucleusGroup, { type AddChild, type OpenState } from './NucleusGroup';
import AddHere from './AddHere';
import { localityPreset, type CreatePreset } from '@/lib/createPreset';
import { childTree, homeTop, type ChildNode } from '@/lib/children';
import AppHeader from './AppHeader';
import { searchNuclei } from '@/lib/nucleusSearch';
import { addressHitLine } from '@/lib/addressSearch';
import { useAddressSearch } from './useAddressSearch';
import { usePeopleSearch } from './usePeopleSearch';
import { PersonPopup } from './PersonPopup';
import { PEOPLE_FIRST, PEOPLE_MORE, personHit } from '@/lib/personSearch';
import { PersonMenu } from './PersonMenu';
import { individualDisplayName } from '@/lib/personName';
import { AddPerson } from './people/AddPerson';
import { addMenu } from '@/lib/personActions';

const ADD: React.CSSProperties = { minHeight: 44, padding: '0 14px', borderRadius: 6, border: '1px solid #bee3f8', background: '#ebf4ff', color: '#2b6cb0', fontWeight: 600, fontSize: 14, cursor: 'pointer', whiteSpace: 'nowrap' };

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
  // Clusters where the user may add a person: "+ Add" offers Person… (coordinator, 2026-12-12).
  personClusters?: string[];
}

function nucleusCountLabel(n: number): string {
  return `${n} nucle${n !== 1 ? 'i' : 'us'}`;
}

export default function Picker({ rows, email, onSelect, openState, onAdd, canCreateIn, onAddIn, addChild, onAdmin, personClusters = [] }: Props) {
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
  // "Include archived" (owner's Q174), for Administrators and CSOs: those with the Admin link. cluster-notebook decides,
  // per person, who may see an archived one.
  const [withArchived, setWithArchived] = useState(false);
  const includeArchived = Boolean(onAdmin) && withArchived;
  const peopleResult = usePeopleSearch(query, peopleLimit, includeArchived);
  const peopleShown = peopleResult.forQuery === addressQuery && peopleResult.archived === includeArchived ? peopleResult : null;
  const [addingPerson, setAddingPerson] = useState(false);
  const adds = addMenu(personClusters.length > 0, Boolean(onAdd));
  const pickAdd = (key: 'person' | 'nucleus') => { if (key === 'person') setAddingPerson(true); else onAdd?.(); };
  const [openPerson, setOpenPerson] = useState<{ id: string; name: string; nucleus: string | null; householdSize: number; inSrp?: boolean } | null>(null);

  function toggle(key: string) { openState.onOpenChange(key, !openState.open[key]); }

  // The nuclei at the top of a cluster or locality: each a row, or a bar over its children (any depth, see childTree,
  // taken from the whole cluster so an Area's children come along wherever they are listed).
  type Top = { row: NucleusSummary; nodes: ChildNode[] };
  function renderTops(tops: Top[], keyPrefix: string) {
    return tops.map(t => t.nodes.length === 0
      ? <NucleusListRow key={t.row.nucleus} r={t.row} onSelect={onSelect} addChild={addChild} />
      : <NucleusGroup key={t.row.nucleus} label={t.row.nucleus} row={t.row} nodes={t.nodes} onSelect={onSelect} openState={openState} keyPrefix={keyPrefix} addChild={addChild} />);
  }
  // How many nuclei a locality shows, its tops and everything under them, each counted once.
  function shownCount(tops: Top[]): number {
    const seen = new Set<string>();
    const walk = (nodes: ChildNode[]) => nodes.forEach(n => { seen.add(n.row.nucleus); walk(n.children); });
    tops.forEach(t => { seen.add(t.row.nucleus); walk(t.nodes); });
    return seen.size;
  }

  // Inside a cluster (owner, 2026-12-02, #246): first the nuclei with neither a locality nor a parent, straight under
  // the cluster heading; then the localities alphabetically. Every nucleus appears inside its parent; one with a
  // locality whose parent has none (an Area) also appears at the top of its locality, with its children (homeTop).
  // The same nucleus can so show twice; open-state keys carry the cluster or locality prefix, so each place keeps its own.
  function renderLocalityGroups(clusterRows: NucleusSummary[], keyPrefix: string, clusterName: string) {
    const atCluster: Top[] = [];
    const localityMap: Record<string, Top[]> = {};
    [...clusterRows].sort((a, b) => a.nucleus.localeCompare(b.nucleus)).forEach(r => {
      const where = homeTop(clusterRows, r);
      if (where === undefined) return;
      const top = { row: r, nodes: childTree(clusterRows, r.nucleus) };
      if (where === null) atCluster.push(top);
      else (localityMap[where] ??= []).push(top);
    });
    const localityOrder = Object.keys(localityMap).sort((a, b) => a.localeCompare(b));
    // One locality and nothing at the cluster: nothing to choose between, so it needs no click to open.
    const isSingleLocality = localityOrder.length === 1 && atCluster.length === 0;

    return [
      ...(atCluster.length ? [<div key={`${keyPrefix}__cluster`}>{renderTops(atCluster, `${keyPrefix}__cluster`)}</div>] : []),
      ...localityOrder.map(loc => {
      const tops = localityMap[loc];
      const localityKey = `${keyPrefix}__loc_${loc}`;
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
              <span className="cluster-name">{loc}</span>
              {canCreateIn(clusterName) && (
                <AddHere where={loc} onClick={() => onAddIn(localityPreset(rows, clusterName, loc))} />
              )}
            </div>
            <span className="cluster-count">{nucleusCountLabel(shownCount(tops))}</span>
          </div>
          <div className={`cluster-rows${isOpen ? ' open' : ''}`}>
            {renderTops(tops, localityKey)}
          </div>
        </div>
      );
      }),
    ];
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
    <>
    <AppHeader title="My Nuclei" page="home">
      {email && <div className="meta">{email}</div>}
    </AppHeader>
    <div className="picker-container">
      {/* "+ Add" is an action, not a place to go: beside the search, out of the header's buttons (coordinator, 2026-12-12). */}
      <div style={{ padding: '8px 0', display: 'flex', gap: 8 }}>
        <input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Search…" aria-label="Search nuclei"
          style={{ flex: 1, minWidth: 0, boxSizing: 'border-box', minHeight: 44, padding: '6px 10px', border: '1px solid #e2e8f0', borderRadius: 6, fontSize: 16 }} />
        {/* Person… first, then Neighborhood… (owner); with only one, straight to it. */}
        {adds.length === 1 && (
          <button type="button" onClick={() => pickAdd(adds[0].key)} style={ADD}>+ Add</button>
        )}
        {adds.length > 1 && (
          <PersonMenu items={adds} onPick={k => pickAdd(k as 'person' | 'nucleus')} trigger={{ content: '+ Add', label: '+ Add', style: ADD }} />
        )}
      </div>

      {searching && (
        <div>
          {matches.map(r => <NucleusListRow key={r.nucleus} r={r} onSelect={onSelect} addChild={addChild} showLocality />)}
          <div style={{ fontSize: 12, color: '#718096', padding: '6px 4px' }}>
            {matches.length === 0 ? 'No nucleus matches.' : matches.length === 1 ? '1 nucleus' : `${matches.length} nuclei`}
          </div>
          {addressQuery.length >= 2 && (
            <div aria-live="polite">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 4px 4px' }}>
                <span style={{ fontSize: 12, fontWeight: 700, color: '#4a5568' }}>People</span>
                {onAdmin && (
                  <label style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, color: '#4a5568', minHeight: 44, cursor: 'pointer' }}>
                    <input type="checkbox" checked={withArchived} onChange={e => setWithArchived(e.target.checked)} style={{ width: 18, height: 18 }} />
                    Include archived
                  </label>
                )}
              </div>
              {peopleShown === null && <div style={{ fontSize: 12, color: '#718096', padding: '2px 4px' }}>Searching people…</div>}
              {peopleShown?.failed && <div style={{ fontSize: 12, color: '#c53030', padding: '2px 4px' }}>Couldn&apos;t search people.</div>}
              {peopleShown && !peopleShown.failed && peopleShown.people.length === 0 && <div style={{ fontSize: 12, color: '#718096', padding: '2px 4px' }}>No person matches.</div>}
              {peopleShown?.people.map(m => {
                const hit = personHit(m);
                return (
                  <button key={hit.id} type="button" className="picker-item" style={{ display: 'block', width: '100%', textAlign: 'left', font: 'inherit', minWidth: 0 }}
                    onClick={() => setOpenPerson({ id: hit.id, name: hit.name, nucleus: hit.nucleus, householdSize: m.individual.household?.size ?? 0, inSrp: hit.inSrp })}>
                    <span style={{ display: 'block', fontSize: 14, color: hit.archived ? '#718096' : '#2d3748' }}>
                      <PersonName name={hit.name} inSrp={hit.inSrp} archived={hit.archived} />
                    </span>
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

      {addingPerson && (
        <AddPerson clusters={personClusters} onClose={() => setAddingPerson(false)}
          // Made, or already here: show them in the person popup.
          onMade={d => setOpenPerson({ id: d.individual.id, name: individualDisplayName(d.individual), nucleus: d.homeNucleus?.name ?? null, householdSize: 0, inSrp: d.individual.inSrp })}
          onExisting={m => setOpenPerson({ id: m.id, name: m.name, nucleus: m.nucleus ?? null, householdSize: 0, inSrp: m.inSrp })} />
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
                    <span className="cluster-count">{nucleusCountLabel(clusterRows.length)}</span>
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
    </>
  );
}
