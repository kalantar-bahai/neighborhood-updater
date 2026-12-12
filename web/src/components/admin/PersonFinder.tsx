'use client';

import { useEffect, useRef, useState } from 'react';
import type { AdminPerson } from '@/lib/clusterNotebook';
import { adminRead } from '@/lib/apiClient';
import { adminPersonTags } from '@/lib/admin';
import { INPUT, TAG } from './styles';
import PersonChoice from '../PersonChoice';
import { individualDisplayName } from '@/lib/personName';
import { AddPersonButton, type Picked } from '../people/AddPersonButton';

const DEBOUNCE_MS = 300;

// Search people in one cluster. Every result shows age and place path so same-named people can be told
// apart; the caller gets the whole AdminPerson and must use its individual id from then on, never the name.
// offerArchived (the merge page's Remove side, #364): "Include archived", as on Home search; the route then adds people
// archived in SRP, the only archived people a merge can remove, tagged as such.
// allowAdd (Roles, Invite; not Merge, which is for people who exist): someone not found is added with the one Add
// person form (Q195), with no starting neighborhood, and then picked as if found.
export default function PersonFinder({ cluster, offerArchived = false, allowAdd = false, onPick }: {
  cluster: string; offerArchived?: boolean; allowAdd?: boolean; onPick: (p: AdminPerson) => void;
}) {
  const [text, setText] = useState('');
  const [withArchived, setWithArchived] = useState(false);
  const includeArchived = offerArchived && withArchived;
  const [results, setResults] = useState<AdminPerson[] | null>(null);
  const [error, setError] = useState('');
  const [searching, setSearching] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Only the latest search may write results, so a slow early response can't replace a newer one.
  const seq = useRef(0);

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const search = async (q: string, n: number, archived: boolean) => {
    const { data, error } = await adminRead(`/api/admin/people?cluster=${encodeURIComponent(cluster)}&q=${encodeURIComponent(q)}${archived ? '&archived=1' : ''}`, 'Search failed');
    if (n !== seq.current) return;
    if (error) { setError(error); setResults(null); }
    else { setError(''); setResults(data.people); }
    setSearching(false);
  };

  const onChange = (value: string, archived = includeArchived) => {
    setText(value);
    if (timer.current) clearTimeout(timer.current);
    const q = value.trim();
    const n = ++seq.current;
    if (!q) { setResults(null); setError(''); setSearching(false); return; }
    setSearching(true);
    timer.current = setTimeout(() => { void search(q, n, archived); }, DEBOUNCE_MS);
  };

  // The person just added (or tapped under "Already here?"), read as this search reads people, then picked. If they
  // can't be read back, their name stays in the box so the search shows them.
  async function pickAdded(p: Picked) {
    const { data } = await adminRead(`/api/admin/people?cluster=${encodeURIComponent(cluster)}&q=${encodeURIComponent(p.name)}`, 'Search failed');
    const found = (data?.people as AdminPerson[] | undefined)?.find(x => x.individual.id === p.id);
    if (found) onPick(found);
    else onChange(p.name);
  }

  return (
    <div>
      <input
        type="text"
        value={text}
        onChange={e => onChange(e.target.value)}
        placeholder="Find a person in this cluster…"
        aria-label="Find a person in this cluster"
        style={INPUT}
      />
      {offerArchived && (
        <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, color: '#4a5568', minHeight: 44, cursor: 'pointer' }}>
          <input type="checkbox" checked={withArchived} onChange={e => { setWithArchived(e.target.checked); onChange(text, e.target.checked); }} style={{ width: 18, height: 18 }} />
          Include archived
        </label>
      )}
      {error && <div style={{ color: '#c53030', fontSize: 13, marginTop: 6 }}>{error}</div>}
      {searching && <div style={{ fontSize: 12, color: '#718096', marginTop: 6 }}>Searching…</div>}
      {!searching && results && results.length === 0 && <div style={{ fontSize: 13, color: '#718096', marginTop: 6 }}>No one found.</div>}
      {allowAdd && !searching && results && <AddPersonButton name={text} cluster={cluster} onPicked={p => void pickAdded(p)} />}
      {results && results.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 8 }}>
          {results.map(p => {
            return (
              <button
                key={p.individual.id}
                type="button"
                onClick={() => onPick(p)}
                style={{ textAlign: 'left', background: 'white', border: '1px solid #cbd5e0', borderRadius: 6, padding: '6px 8px', fontSize: 14, cursor: 'pointer', display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', minWidth: 0 }}
              >
                <span style={{ flex: '1 1 200px', minWidth: 0 }}>
                  <PersonChoice name={individualDisplayName(p.individual)} inSrp={p.individual.inSrp} ageCategory={p.ageCategory} address={p.address ?? null} place={p.placePath.join(' › ')} />
                </span>
                {p.individual.archivedAt && <span style={TAG}>Archived in SRP</span>}
                {adminPersonTags(p).map(t => <span key={t} style={TAG}>{t}</span>)}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
