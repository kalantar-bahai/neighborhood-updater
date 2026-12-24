'use client';

import { useEffect, useRef, useState } from 'react';
import type { ActivityChange, ActivityTypeCode, CreatePlace } from '@/lib/clusterNotebook';
import { activityTypeFromParam } from '@/lib/activityView';
import { apiFetch, readJsonLenient } from '@/lib/apiClient';
import { sendActivityChange } from './activityApi';
import { CreateFlow } from './ActivityFlows';
import FlowScreen from './FlowScreen';

const ROW: React.CSSProperties = {
  display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%', minHeight: 44, padding: '8px 0',
  border: 'none', borderBottom: '1px solid #edf2f7', background: 'none', font: 'inherit', fontSize: 15, color: '#2d3748', textAlign: 'left', cursor: 'pointer',
};

// A new activity from a link that names several places and none of its own (#570): first where, from only the places
// cluster-notebook says this user may start one in, then the usual steps. With one such place it starts there; with
// none it says so. onDone hears the change made, or null when the user leaves.
export default function CreateFromLink({ code, nuclei, places, onDone }: {
  code: ActivityTypeCode; nuclei: string[]; places: string[]; onDone: (change: ActivityChange | null) => void;
}) {
  const kind = activityTypeFromParam(code)!;
  const [allowed, setAllowed] = useState<CreatePlace[] | null>(null);
  const [error, setError] = useState('');
  const [chosen, setChosen] = useState<CreatePlace | null>(null);
  // Set by send and read by the close that follows it at once, so a ref, not state.
  const created = useRef<ActivityChange | null>(null);
  const query = new URLSearchParams([...nuclei.map(n => ['nucleus', n]), ...places.map(p => ['place', p])]).toString();

  function load() {
    apiFetch(`/api/activities/create-places?${query}`)
      .then(r => readJsonLenient(r, "Couldn't check where you may start one."))
      .then((d: { places: CreatePlace[] }) => setAllowed(d.places), (e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  }
  useEffect(() => { load(); }, [query]); // eslint-disable-line react-hooks/exhaustive-deps

  const title = `New ${kind.singular.toLowerCase()}`;
  const only = allowed?.length === 1 ? allowed[0] : null;
  const at = chosen ?? only;
  if (at) {
    const owner = at.owner;
    return (
      <CreateFlow owner={owner} code={code} singular={kind.singular} allowNew={at.peopleNotInSrpAllowed}
        localities={'place' in owner ? [{ id: owner.place, name: owner.name }] : undefined}
        onClose={() => { if (created.current || only) onDone(created.current); else setChosen(null); }}
        send={async body => { const r = await sendActivityChange(body); if (!r.ok) return r.error; created.current = r.change; return null; }} />
    );
  }

  return (
    <FlowScreen title={title} onBack={() => onDone(null)} error={error}
      primary={error ? { label: 'Try again', onClick: () => { setError(''); load(); } } : undefined}>
      {!allowed && !error && <div style={{ fontSize: 13, color: '#718096' }}>Loading…</div>}
      {allowed?.length === 0 && <div style={{ fontSize: 15, color: '#2d3748' }}>You can&apos;t start one in these places.</div>}
      {allowed && allowed.length > 1 && (
        <div>
          <div style={{ fontSize: 12, fontWeight: 600, color: '#4a5568', textTransform: 'uppercase', letterSpacing: 0.3, marginBottom: 4 }}>Where</div>
          {allowed.map(p => (
            <button key={'nucleus' in p.owner ? `n:${p.owner.nucleus}` : `p:${p.owner.place}`} type="button" style={ROW} onClick={() => setChosen(p)}>
              <span>{p.name}</span>
              <span aria-hidden style={{ color: '#a0aec0' }}>›</span>
            </button>
          ))}
        </div>
      )}
    </FlowScreen>
  );
}
