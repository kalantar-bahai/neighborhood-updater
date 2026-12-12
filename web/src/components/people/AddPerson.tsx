'use client';

import { useEffect, useState } from 'react';
import type { PersonDetails, PersonMatch } from '@/lib/clusterNotebook';
import { personHit } from '@/lib/personSearch';
import { createSearchSchedule } from '@/lib/searchSchedule';
import PersonChoice from '../PersonChoice';
import { PersonDetailsEditor } from './PersonDetailsEditor';
import { fetchNewPerson } from './api';

// Add person (coordinator 2026-12-12): one form for making someone, with full entry. It is Edit details itself
// (PersonDetailsEditor's create), so the fields, their order and their parts are the same; only First name is needed,
// and Neighborhood may stay empty. One Save makes them, all or nothing. While the name is typed, people it may already
// be show under it; tapping one opens them instead (onExisting). A Cluster choice only when the user may add in several.
// startName / startNucleus: what the place it's opened from already knows (Home: nothing).
export type Match = { id: string; name: string; where: string; inSrp: boolean; nucleus?: string | null };

export function matchQuery(name: { firstName: string; familyName: string }): string {
  const q = [name.firstName.trim(), name.familyName.trim()].filter(Boolean).join(' ');
  return q.length >= 2 ? q : '';
}

export function MatchList({ people, onPick }: { people: Match[]; onPick: (m: Match) => void }) {
  if (people.length === 0) return null;
  return (
    <div role="group" aria-label="Already here?" style={{ display: 'flex', flexDirection: 'column', border: '1px solid #e2e8f0', borderRadius: 6, padding: '4px 8px' }}>
      <div style={{ fontSize: 12, fontWeight: 700, color: '#4a5568', padding: '4px 2px' }}>Already here?</div>
      {people.map(p => (
        <button key={p.id} type="button" onClick={() => onPick(p)}
          style={{ textAlign: 'left', background: 'none', border: 'none', padding: '6px 2px', cursor: 'pointer', minWidth: 0, minHeight: 44 }}>
          <PersonChoice name={p.name} inSrp={p.inSrp} ageCategory={null} address={null} place={p.where} />
        </button>
      ))}
    </div>
  );
}

// People the name may already be: Home's search (findPeople), a moment after typing stops; only the latest answers.
function Matches({ name, onPick }: { name: { firstName: string; familyName: string }; onPick: (m: Match) => void }) {
  const query = matchQuery(name);
  const [found, setFound] = useState<{ query: string; people: Match[] }>({ query: '', people: [] });
  const [schedule] = useState(() => createSearchSchedule(300));
  useEffect(() => schedule(query, (q, isLatest) => {
    if (!q) return;
    void fetch(`/api/people-search?search=${encodeURIComponent(q)}`).then(r => (r.ok ? r.json() : null)).then((d: { people: PersonMatch[] } | null) => {
      if (isLatest() && d) setFound({ query: q, people: d.people.map(m => ({ ...personHit(m) })) });
    }, () => {});
  }), [query, schedule]);
  return <MatchList people={found.query === query ? found.people : []} onPick={onPick} />;
}

export function AddPerson({ clusters, startName = '', startNucleus = null, onMade, onExisting, onClose }: {
  clusters: string[]; startName?: string; startNucleus?: string | null;
  onMade: (d: PersonDetails) => void; onExisting: (m: Match) => void; onClose: () => void;
}) {
  const [cluster, setCluster] = useState(clusters[0] ?? '');
  const [form, setForm] = useState<{ cluster: string; details: PersonDetails | null; error: string }>({ cluster: '', details: null, error: '' });
  useEffect(() => {
    if (!cluster) return;
    let live = true;
    fetchNewPerson(cluster).then(
      details => { if (live) setForm({ cluster, details, error: '' }); },
      (e: unknown) => { if (live) setForm({ cluster, details: null, error: e instanceof Error ? e.message : "Couldn't open the form." }); },
    );
    return () => { live = false; };
  }, [cluster]);

  const top = clusters.length > 1 && (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <label htmlFor="add-person-cluster" style={{ fontSize: 13, fontWeight: 600, color: '#2d3748' }}>Cluster</label>
      <select id="add-person-cluster" value={cluster} onChange={e => setCluster(e.target.value)}
        style={{ fontSize: 16, padding: '8px 10px', borderRadius: 6, border: '1px solid #cbd5e0', width: '100%' }}>
        {clusters.map(c => <option key={c} value={c}>{c}</option>)}
      </select>
    </div>
  );
  if (form.error && form.cluster === cluster) return <div role="alert" style={{ fontSize: 13, color: '#c53030' }}>{form.error}</div>;
  if (!form.details || form.cluster !== cluster) return null;
  return (
    // Keyed by cluster: another cluster has its own items, so the form starts again.
    <PersonDetailsEditor key={cluster} nucleus={null} details={form.details} inSrp={false} householdSize={0}
      onSaved={() => {}} onClose={onClose}
      create={{
        cluster, start: startName ? { firstName: startName, familyName: '' } : undefined, startNucleus, top: top || undefined,
        belowName: name => <Matches name={name} onPick={m => { onClose(); onExisting(m); }} />,
        onMade,
      }} />
  );
}
