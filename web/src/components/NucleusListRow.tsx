'use client';

import React from 'react';
import { NucleusSummary } from '@/types';
import SrpBadge from './SrpBadge';
import AddHere from './AddHere';
import type { AddChild } from './NucleusGroup';

export function typeBadgeStyle(nucleusType: string): React.CSSProperties {
  const t = (nucleusType || '').toLowerCase();
  if (t === 'neighborhood') return { background: '#bee3f8', color: '#2c5282' };
  if (t === 'network')      return { background: '#c6f6d5', color: '#276749' };
  if (t === 'population')   return { background: '#e9d8fd', color: '#553c9a' };
  return {};
}

// A nucleus's stage and SRP badges, the same on a list row and on a parent bar (#177).
export function NucleusBadges({ r }: { r: NucleusSummary }) {
  return (
    <>
      {r.stage && <span className="stage-badge" style={typeBadgeStyle(r.nucleusType)}>{r.stage}</span>}
      <SrpBadge state={r.srpState} action={r.srpAction ?? undefined} />
    </>
  );
}

// One nucleus in a list: name, stage and SRP badges, and "+ Add" (a child of this nucleus) where the user may create
// one, the same as on a parent bar (owner, 2026-12-01). A tap opens the nucleus. The locality shows only where the row
// isn't already under its locality's heading (search results).
export default function NucleusListRow({ r, isPocket, onSelect, addChild, showLocality = false }: {
  r: NucleusSummary;
  isPocket: boolean;
  onSelect: (name: string) => void;
  addChild?: AddChild;
  showLocality?: boolean;
}) {
  return (
    <div className={`picker-item${isPocket ? ' pocket-item' : ''}`} onClick={() => onSelect(r.nucleus)}>
      <div>
        <div className="name">
          <span>{r.nucleus}</span>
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
