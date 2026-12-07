'use client';

import { useEffect, useRef, useState } from 'react';
import type { AdminCluster, AdminPerson, MergePreview } from '@/lib/clusterNotebook';
import { adminRead } from '@/lib/apiClient';
import { individualDisplayName } from '@/lib/personName';
import { activityEntryText, entryName, fieldLabel, householdText, localDataLines, mergeValueText, outcomeText } from '@/lib/mergePreview';
import PageHeader, { HeaderButton } from '../PageHeader';
import PersonChoice from '../PersonChoice';
import PersonFinder from './PersonFinder';
import { BTN, INPUT, TAG } from './styles';

// Merge two people (Q134), step 1: pick the person to keep and the person to remove in one cluster, and see what a
// merge would do. Read only: nothing is changed, and the preview never asks SRP. Administrators only.

type State =
  | { kind: 'loading' }
  | { kind: 'denied'; message: string }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; clusters: AdminCluster[] };

type Preview =
  | { kind: 'none' }
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; preview: MergePreview };

const goAdmin = () => { window.location.href = '/admin'; };
const SECTION = { fontSize: 13, fontWeight: 600, color: '#2d3748', margin: '14px 0 6px' } as const;
const MUTED = { fontSize: 13, color: '#718096' } as const;

function Header() {
  return (
    <PageHeader title="Merge people" sub="One person entered twice: keep one, remove the other">
      <HeaderButton onClick={goAdmin}>Admin</HeaderButton>
    </PageHeader>
  );
}

// One of the two people: a finder until chosen, then the person with Change.
function Side({ label, cluster, person, onPick }: {
  label: string; cluster: string; person: AdminPerson | null; onPick: (p: AdminPerson | null) => void;
}) {
  return (
    <div className="card" style={{ padding: 12 }}>
      <div style={{ ...SECTION, marginTop: 0 }}>{label}</div>
      {person ? (
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <span style={{ flex: 1, minWidth: 0 }}>
            <PersonChoice name={individualDisplayName(person.individual)} ageCategory={person.ageCategory} address={person.address ?? null} place={person.placePath.join(' › ')} />
          </span>
          <button type="button" style={BTN} onClick={() => onPick(null)}>Change</button>
        </div>
      ) : (
        <PersonFinder cluster={cluster} onPick={onPick} />
      )}
    </div>
  );
}

function PreviewView({ preview, onSwap }: { preview: MergePreview; onSwap: () => void }) {
  const { fields, activities, household, localData, byHand, blockers } = preview;
  return (
    <div className="card" style={{ padding: 12 }}>
      {blockers.length > 0 && (
        <div style={{ border: '1px solid #feb2b2', background: '#fff5f5', borderRadius: 6, padding: 10, marginBottom: 8 }}>
          <div style={{ fontSize: 13, fontWeight: 600, color: '#c53030', marginBottom: 4 }}>These two can&apos;t be merged yet</div>
          {blockers.map(b => (
            <div key={b.code} style={{ fontSize: 13, color: '#2d3748', marginTop: 4 }}>
              {b.message}
              {b.code === 'KEEP_NOT_IN_SRP' && <> <button type="button" style={BTN} onClick={onSwap}>Swap them</button></>}
            </div>
          ))}
        </div>
      )}
      {blockers.some(b => b.code === 'SAME_PERSON') ? null : (
        <>
          <div style={{ ...SECTION, marginTop: 0 }}>Details that differ</div>
          {fields.length === 0 ? <div style={MUTED}>None: their details are the same.</div> : fields.map(f => (
            <div key={f.field} style={{ borderTop: '1px solid #edf2f7', padding: '6px 0' }}>
              <div style={{ fontSize: 13, color: '#4a5568', display: 'flex', gap: 6, alignItems: 'center' }}>
                {fieldLabel(f.field)}{f.sentToSrp && <span style={TAG} title="Sent to SRP">SRP</span>}
              </div>
              {(['KEEP', 'REMOVE'] as const).map(side => (
                <div key={side} style={{ display: 'flex', gap: 8, fontSize: 14, marginTop: 2 }}>
                  <span style={{ width: 64, flexShrink: 0, ...MUTED }}>{side === 'KEEP' ? 'Kept' : 'Removed'}</span>
                  <span style={{ flex: 1, minWidth: 0, whiteSpace: 'pre-line', overflowWrap: 'anywhere', fontWeight: f.suggested === side ? 600 : 400 }}>
                    {mergeValueText(f.field, side === 'KEEP' ? f.keepValue : f.removeValue)}
                  </span>
                  {f.suggested === side && <span style={{ ...MUTED, whiteSpace: 'nowrap' }}>✓ suggested</span>}
                </div>
              ))}
            </div>
          ))}

          <div style={SECTION}>Activities of the person removed</div>
          {activities.length === 0 ? <div style={MUTED}>None.</div> : activities.map((a, i) => (
            <div key={`${a.activity.id}:${a.studyItemTitle ?? ''}:${i}`} style={{ borderTop: '1px solid #edf2f7', padding: '6px 0' }}>
              <div style={{ fontSize: 14, overflowWrap: 'anywhere' }}>{activityEntryText(a)}</div>
              <div style={{ fontSize: 12, color: a.outcome === 'BY_HAND' ? '#c05621' : '#718096' }}>{outcomeText(a.outcome)}</div>
            </div>
          ))}

          <div style={SECTION}>Household</div>
          <div style={{ fontSize: 14 }}>{householdText(household)}</div>

          <div style={SECTION}>Also moves to the person kept</div>
          {localDataLines(localData).map(l => <div key={l} style={{ fontSize: 14 }}>{l}</div>)}

          {byHand.length > 0 && (
            <>
              <div style={SECTION}>To do by hand in SRP</div>
              {byHand.map((b, i) => (
                <div key={`${b.kind}:${i}`} style={{ fontSize: 14, borderTop: '1px solid #edf2f7', padding: '6px 0', overflowWrap: 'anywhere' }}>
                  {b.message}
                  {b.activity && <div style={{ fontSize: 12, color: '#718096' }}>{entryName(b.activity, b.studyItemTitle)}</div>}
                </div>
              ))}
            </>
          )}
        </>
      )}
      <div style={{ ...MUTED, marginTop: 14 }}>This is a preview. Nothing has been changed.</div>
    </div>
  );
}

export default function MergeClient() {
  const [state, setState] = useState<State>({ kind: 'loading' });
  const [cluster, setCluster] = useState('');
  const [keep, setKeep] = useState<AdminPerson | null>(null);
  const [remove, setRemove] = useState<AdminPerson | null>(null);
  const [preview, setPreview] = useState<Preview>({ kind: 'none' });
  // Only the latest preview may show, so a slow early answer can't replace a newer one.
  const seq = useRef(0);

  useEffect(() => {
    fetch('/api/admin/merge')
      .then(async r => {
        const data = await r.json().catch(() => ({}));
        if (r.status === 403) { setState({ kind: 'denied', message: data.error || 'Access denied' }); return; }
        if (!r.ok || data.error) { setState({ kind: 'error', message: data.error || 'Failed to load.' }); return; }
        const clusters: AdminCluster[] = data.clusters ?? [];
        setState({ kind: 'ready', clusters });
        if (clusters.length === 1) setCluster(clusters[0].name);
      })
      .catch(() => setState({ kind: 'error', message: 'Failed to load. Please refresh.' }));
  }, []);

  // Called from the pick handlers, never from an effect.
  const load = async (k: AdminPerson | null, r: AdminPerson | null) => {
    const n = ++seq.current;
    if (!k || !r) { setPreview({ kind: 'none' }); return; }
    setPreview({ kind: 'loading' });
    const { data, error } = await adminRead(`/api/admin/merge?keep=${encodeURIComponent(k.individual.id)}&remove=${encodeURIComponent(r.individual.id)}`, 'Could not show what a merge would do');
    if (n !== seq.current) return;
    setPreview(error ? { kind: 'error', message: error } : { kind: 'ready', preview: data.preview });
  };

  const pickKeep = (p: AdminPerson | null) => { setKeep(p); void load(p, remove); };
  const pickRemove = (p: AdminPerson | null) => { setRemove(p); void load(keep, p); };
  const swap = () => { setKeep(remove); setRemove(keep); void load(remove, keep); };
  const pickCluster = (name: string) => { setCluster(name); setKeep(null); setRemove(null); void load(null, null); };

  if (state.kind === 'loading') return <div className="loading-state">Loading...</div>;
  if (state.kind !== 'ready') {
    return (
      <div className="picker-container">
        <Header />
        <p style={{ marginTop: 16, color: state.kind === 'error' ? '#c53030' : undefined }}>{state.message}</p>
      </div>
    );
  }

  return (
    <div className="picker-container" style={{ paddingBottom: 40 }}>
      <Header />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 10 }}>
        {state.clusters.length > 1 && (
          <select aria-label="Cluster" value={cluster} onChange={e => pickCluster(e.target.value)} style={INPUT}>
            <option value="">Choose a cluster…</option>
            {state.clusters.map(c => <option key={c.id} value={c.name}>{c.name}</option>)}
          </select>
        )}
        {cluster && (
          <>
            <Side key={`keep:${cluster}`} label="Keep" cluster={cluster} person={keep} onPick={pickKeep} />
            <Side key={`remove:${cluster}`} label="Remove" cluster={cluster} person={remove} onPick={pickRemove} />
            {keep && remove && (
              <div><button type="button" style={BTN} onClick={swap}>Swap keep and remove</button></div>
            )}
            {preview.kind === 'loading' && <div style={MUTED}>Working out what a merge would do…</div>}
            {preview.kind === 'error' && <div style={{ color: '#c53030', fontSize: 13 }}>{preview.message}</div>}
            {preview.kind === 'ready' && <PreviewView preview={preview.preview} onSwap={swap} />}
          </>
        )}
      </div>
    </div>
  );
}
