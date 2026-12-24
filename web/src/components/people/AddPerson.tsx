'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Modal from '../Modal';
import { btn } from './shared';
import type { PersonDetails, PersonMatch } from '@/lib/clusterNotebook';
import { personHit } from '@/lib/personSearch';
import { createSearchSchedule } from '@kalantar-bahai/activity-ui';
import PersonChoice from '../PersonChoice';
import { PersonDetailsEditor } from './PersonDetailsEditor';
import { fetchNewPerson } from './api';
import { splitStartName } from '@/lib/addPerson';
import { HowKnown, askHowKnown, once } from './HowKnown';
import { individualDisplayName } from '@/lib/personName';
import { apiFetch } from '@/lib/apiClient';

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
    void apiFetch(`/api/people-search?search=${encodeURIComponent(q)}`).then(r => (r.ok ? r.json() : null)).then((d: { people: PersonMatch[] } | null) => {
      if (isLatest() && d) setFound({ query: q, people: d.people.map(m => ({ ...personHit(m) })) });
    }, () => {});
  }), [query, schedule]);
  return <MatchList people={found.query === query ? found.people : []} onPick={onPick} />;
}

// require 'srp': a class, group or study circle, where SRP needs more (Q195).
// only (Q201): the neighborhoods they may add into when that's all they may do; null for anywhere in the cluster.
export function AddPerson({ clusters, only = null, startName = '', startNucleus = null, require, atLocalities, placeOptional, onMade, onExisting, onClose }: {
  clusters: string[]; only?: string[] | null; startName?: string; startNucleus?: string | null; require?: 'srp';
  atLocalities?: { id: string; name: string }[]; placeOptional?: boolean;
  onMade: (d: PersonDetails) => void; onExisting: (m: Match) => void; onClose: () => void;
}) {
  const [cluster, setCluster] = useState(clusters[0] ?? '');
  // After Save, "How do you know Ben?" (HowKnown, the owner's choice, Q197), unless they may have no notes. Then it goes
  // on exactly as without it, once.
  const [asking, setAsking] = useState<{ person: PersonDetails; finish: () => void } | null>(null);
  const keepOpen = useRef(false);
  const made = (d: PersonDetails) => {
    if (!askHowKnown(d.canAddNote)) { onMade(d); return; }
    keepOpen.current = true;
    setAsking({ person: d, finish: once(() => { onClose(); onMade(d); }) });
  };
  // The editor closes itself after Save; while asking, Add person stays (only the popup shows).
  const closeEditor = () => { if (!keepOpen.current) onClose(); };
  // What has been typed (the editor tells us): another cluster or "Already here?" asks before dropping it.
  const entered = useRef({ any: false, beyondName: false });
  const onEntered = useCallback((e: { any: boolean; beyondName: boolean }) => { entered.current = e; }, []);
  const discardOk = (what: 'any' | 'beyondName') => !entered.current[what] || window.confirm('Discard your changes?');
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
      {/* Another cluster has its own items and neighborhoods, so the form starts again: ask first. */}
      <select id="add-person-cluster" value={cluster} onChange={e => { if (discardOk('any')) setCluster(e.target.value); }}
        style={{ fontSize: 16, padding: '8px 10px', borderRadius: 6, border: '1px solid #cbd5e0', width: '100%' }}>
        {clusters.map(c => <option key={c} value={c}>{c}</option>)}
      </select>
    </div>
  );
  // The form couldn't be opened: say so in a dialog that closes, so "+ Add" works again.
  if (form.error && form.cluster === cluster) {
    return (
      <Modal portal onBackdropClick={onClose} onEscape={onClose} role="dialog" aria-modal="true" aria-label="Add person"
        style={{ background: 'white', borderRadius: 10, width: '100%', maxWidth: 420, padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div role="alert" style={{ fontSize: 14, color: '#c53030' }}>{form.error}</div>
        <button type="button" autoFocus onClick={onClose} style={{ ...btn('white', '#4a5568', '#cbd5e0'), alignSelf: 'flex-end' }}>Close</button>
      </Modal>
    );
  }
  if (asking) {
    return <HowKnown firstName={asking.person.individual.firstName || individualDisplayName(asking.person.individual)} individualId={asking.person.individual.id} onDone={asking.finish} />;
  }
  if (!form.details || form.cluster !== cluster) return null;
  return (
    // Keyed by cluster: another cluster has its own items, so the form starts again.
    <PersonDetailsEditor key={cluster} nucleus={null} details={form.details} inSrp={false} householdSize={0}
      onSaved={() => {}} onClose={closeEditor}
      create={{
        cluster, only, start: startName.trim() ? splitStartName(startName) : undefined, startNucleus, require, top: top || undefined, atLocalities, placeOptional,
        // recheck: asked again after a create whose answer was lost. Opening someone drops what was typed beyond the name: ask.
        belowName: (name, recheck) => <Matches key={recheck} name={name} onPick={m => { if (!discardOk('beyondName')) return; onClose(); onExisting(m); }} />,
        onMade: made, onEntered,
      }} />
  );
}
