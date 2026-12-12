'use client';

import { individualDisplayName } from '@/lib/personName';
import { PersonName } from '../PersonName';
import { useState } from 'react';
import type { AdminPerson } from '@/lib/clusterNotebook';
import { adminPersonDetail, adminPersonTags, findPeople, roleHoldingLine } from '@/lib/admin';
import CollapsibleCard from '../CollapsibleCard';
import { useClusterList } from './useClusterList';
import { INPUT, TAG, TALL_BTN as BTN } from './styles';

const SHOWN = 20;

// People who hold a role in one cluster but cannot sign in yet (spec: admin page, No account yet card). Invite… hands
// the person to the Invite card. `version` goes up when an invitation is sent, so the list re-reads and shows "invited".
// Keyed by cluster in AdminClient.
export default function NoAccountCard({ cluster, version, onInvite }: { cluster: string; version: number; onInvite: (p: AdminPerson) => void }) {
  const [open, setOpen] = useState(true);
  // A re-read (version changed) keeps the list showing; only a first read shows "Loading…".
  const { list: people, loadError } = useClusterList<AdminPerson>(
    `/api/admin/no-account?cluster=${encodeURIComponent(cluster)}`, 'people', "Couldn't load this list", version);
  const [search, setSearch] = useState('');

  const found = people && people.length > 0 ? findPeople(people, search, SHOWN) : null;
  const title = people ? `No account yet (${people.length})` : 'No account yet';

  return (
    <CollapsibleCard
      title={title}
      open={open}
      onToggle={() => setOpen(o => !o)}
    >
      {loadError && <div style={{ color: '#c53030', fontSize: 13 }}>{loadError}</div>}
      {!people && !loadError && <div style={{ fontSize: 12, color: '#718096' }}>Loading…</div>}
      {people && people.length === 0 && <div style={{ fontSize: 13, color: '#718096' }}>Everyone with a role here can sign in.</div>}
      {people && people.length > 0 && (
        <input type="search" value={search} onChange={e => setSearch(e.target.value)}
          placeholder="Search by name or place…" aria-label="Search people with no account" style={{ ...INPUT, marginBottom: 6 }} />
      )}
      {found && found.matched === 0 && <div style={{ fontSize: 13, color: '#718096' }}>No one matches.</div>}
      {found && found.matched > found.shown.length && (
        <div style={{ fontSize: 12, color: '#718096' }}>Showing {found.shown.length} of {found.matched}. Search to find others.</div>
      )}
      {found && found.shown.map(p => (
        <div key={p.individual.id} style={{ padding: '8px 0', borderTop: '1px solid #edf2f7' }}>
          <div style={{ fontSize: 14, display: 'flex', gap: 8, alignItems: 'baseline', flexWrap: 'wrap' }}>
            <span><PersonName name={individualDisplayName(p.individual)} inSrp={p.individual.inSrp} />{adminPersonDetail(p) && ` · ${adminPersonDetail(p)}`}</span>
            {adminPersonTags(p).map(t => <span key={t} style={TAG}>{t}</span>)}
          </div>
          {p.roles && p.roles.length > 0 && (
            <div style={{ fontSize: 13, color: '#718096', marginTop: 2 }}>{p.roles.map(roleHoldingLine).join('; ')}</div>
          )}
          <button type="button" onClick={() => onInvite(p)} style={{ ...BTN, marginTop: 6 }}>Invite…</button>
        </div>
      ))}
    </CollapsibleCard>
  );
}
