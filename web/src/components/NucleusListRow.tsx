'use client';

import React from 'react';
import { NucleusSummary } from '@/types';
import { NucleusSrpDot } from './SrpBadge';
import { HOSTS_PLUS_FACILITATORS_LABEL } from '@/lib/homeCount';
import AddHere from './AddHere';
import type { AddChild } from './NucleusGroup';

export function typeBadgeStyle(nucleusType: string): React.CSSProperties {
  const t = (nucleusType || '').toLowerCase();
  if (t === 'neighborhood') return { background: '#bee3f8', color: '#2c5282' };
  if (t === 'network')      return { background: '#c6f6d5', color: '#276749' };
  if (t === 'population')   return { background: '#e9d8fd', color: '#553c9a' };
  return {};
}

// A nucleus's number and stage badge, the same on a list row and on a parent bar (#177). The number is named
// devotional hosts + educational facilitators (owner 2026-12-04, #292); hover or long-press says so.
export function NucleusBadges({ r }: { r: NucleusSummary }) {
  return (
    <>
      {r.hostsPlusFacilitators !== null && (
        <span className="home-count" title={HOSTS_PLUS_FACILITATORS_LABEL} aria-label={`${r.hostsPlusFacilitators} ${HOSTS_PLUS_FACILITATORS_LABEL}`}>
          {r.hostsPlusFacilitators}
        </span>
      )}
      {r.stage && <span className="stage-badge" style={typeBadgeStyle(r.nucleusType)}>{r.stage}</span>}
    </>
  );
}

// The SRP dot right after a nucleus's name, on a list row and a parent bar (owner 2026-12-04, #292).
export function NameSrpDot({ r }: { r: NucleusSummary }) {
  return <NucleusSrpDot state={r.srpState} action={r.srpAction} srpChanged={r.srpChanged} />;
}

// One nucleus in a list: name and SRP dot, stage badge, and "+ Add" (a child of this nucleus) where the user may create
// one, the same as on a parent bar (owner, 2026-12-01). A tap opens the nucleus. The locality shows only where the row
// isn't already under its locality's heading (search results).
// where: the nucleus an Area's included one really sits in (#550, "A - N (in A)").
export default function NucleusListRow({ r, onSelect, addChild, showLocality = false, where }: {
  r: NucleusSummary;
  onSelect: (name: string) => void;
  addChild?: AddChild;
  showLocality?: boolean;
  where?: string | null;
}) {
  return (
    <div className="picker-item" onClick={() => onSelect(r.nucleus)}>
      <div>
        <div className="name">
          <span>{r.nucleus}</span>
          {where && <span style={{ color: '#718096', fontWeight: 400 }}>(in {where})</span>}
          <NameSrpDot r={r} />
          {addChild?.can(r.nucleus) && <AddHere where={r.nucleus} onClick={() => addChild.open(r.nucleus)} />}
        </div>
        {showLocality && r.locality && <div className="sub">{r.locality}</div>}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <NucleusBadges r={r} />
      </div>
    </div>
  );
}
