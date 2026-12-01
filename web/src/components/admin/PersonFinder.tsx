'use client';

import { useEffect, useRef, useState } from 'react';
import type { AdminPerson } from '@/lib/clusterNotebook';
import { adminRead } from '@/lib/apiClient';
import { adminPersonTags } from '@/lib/admin';
import { INPUT, TAG } from './styles';
import PersonChoice from '../PersonChoice';
import { individualDisplayName } from '@/lib/personName';

const DEBOUNCE_MS = 300;

// Search people in one cluster. Every result shows age and place path so same-named people can be told
// apart; the caller gets the whole AdminPerson and must use its individual id from then on, never the name.
export default function PersonFinder({ cluster, onPick }: { cluster: string; onPick: (p: AdminPerson) => void }) {
  const [text, setText] = useState('');
  const [results, setResults] = useState<AdminPerson[] | null>(null);
  const [error, setError] = useState('');
  const [searching, setSearching] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Only the latest search may write results, so a slow early response can't replace a newer one.
  const seq = useRef(0);

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const search = async (q: string, n: number) => {
    const { data, error } = await adminRead(`/api/admin/people?cluster=${encodeURIComponent(cluster)}&q=${encodeURIComponent(q)}`, 'Search failed');
    if (n !== seq.current) return;
    if (error) { setError(error); setResults(null); }
    else { setError(''); setResults(data.people); }
    setSearching(false);
  };

  const onChange = (value: string) => {
    setText(value);
    if (timer.current) clearTimeout(timer.current);
    const q = value.trim();
    const n = ++seq.current;
    if (!q) { setResults(null); setError(''); setSearching(false); return; }
    setSearching(true);
    timer.current = setTimeout(() => { void search(q, n); }, DEBOUNCE_MS);
  };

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
      {error && <div style={{ color: '#c53030', fontSize: 13, marginTop: 6 }}>{error}</div>}
      {searching && <div style={{ fontSize: 12, color: '#718096', marginTop: 6 }}>Searching…</div>}
      {!searching && results && results.length === 0 && <div style={{ fontSize: 13, color: '#718096', marginTop: 6 }}>No one found.</div>}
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
                  <PersonChoice name={individualDisplayName(p.individual)} ageCategory={p.ageCategory} address={p.address ?? null} place={p.placePath.join(' › ')} />
                </span>
                {adminPersonTags(p).map(t => <span key={t} style={TAG}>{t}</span>)}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
