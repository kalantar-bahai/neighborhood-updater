'use client';
import PersonChoice, { type ChoiceFields } from './PersonChoice';

import { useState } from 'react';
import type { Household } from '@/lib/clusterNotebook';
import { createIndividual } from '@/lib/apiClient';
import { useDebouncedSearch } from './useDebouncedSearch';

type Found = { id: string; name: string; place: string; homeNucleus: string | null; household?: Household | null } & ChoiceFields;

// Search everyone in the cluster (name and place path), or create a new person: at once, or (with onCreate) by
// handing the typed name to the caller, which asks for more first (an activity, #261). allowCreate false hides it.
// With onCancel, Esc and a Cancel button close it (owner, 2026-12-01, #205); closing unmounts it, so what was typed
// is gone.
export default function PersonSearch({ nucleus, hiddenIds, onPick, onCancel, placeholder = 'Find a person in this cluster…', allowCreate = true, onCreate }: {
  nucleus: string; hiddenIds: string[]; onPick: (p: Found) => void; onCancel?: () => void; placeholder?: string; allowCreate?: boolean;
  onCreate?: (name: string) => void;
}) {
  const [input, setInput] = useState('');
  const [results, setResults] = useState<Found[]>([]);
  const [more, setMore] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useDebouncedSearch<Found>(input, nucleus, {
    found: (people, more) => { setResults(people); setMore(more); setError(''); },
    failed: setError,
  });

  async function create(name: string) {
    setBusy(true);
    try {
      const data = await createIndividual(nucleus, name);
      setInput('');
      setResults([]);
      // Just made here: createIndividual never creates anyone in SRP.
      onPick({ id: data.id, name: data.name, place: '', homeNucleus: null, inSrp: false });
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  const query = input.trim();
  return (
    <div style={{ border: '1px solid #e2e8f0', borderRadius: 6, padding: 8, marginBottom: 8 }}>
      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
        <input
          autoFocus
          value={input}
          onChange={e => { setInput(e.target.value); setResults([]); setMore(false); }}
          onKeyDown={onCancel && (e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onCancel(); } })}
          placeholder={placeholder}
          aria-label="Find a person"
          style={{ flex: 1, minWidth: 0 }}
        />
        {onCancel && (
          <button type="button" onClick={onCancel}
            style={{ flex: 'none', minHeight: 36, padding: '4px 10px', background: 'white', color: '#4a5568', border: '1px solid #cbd5e0', borderRadius: 6, cursor: 'pointer', fontSize: 13 }}>
            Cancel
          </button>
        )}
      </div>
      {query && (
        <div style={{ marginTop: 6, display: 'flex', flexDirection: 'column' }}>
          {results.map(p => (
            <button key={p.id} type="button" onClick={() => { setInput(''); setResults([]); onPick(p); }}
              style={{ textAlign: 'left', background: 'none', border: 'none', padding: '6px 2px', cursor: 'pointer', minWidth: 0 }}>
              <PersonChoice name={p.name} ageCategory={p.ageCategory ?? null} address={p.address ?? null} place={p.place} inSrp={p.inSrp}
                note={hiddenIds.includes(p.id) ? '(hidden here)' : undefined} />
            </button>
          ))}
          {more && <div style={{ fontSize: 12, color: '#718096', padding: '2px' }}>Keep typing to narrow the list.</div>}
          {allowCreate && (
            <button type="button" disabled={busy} onClick={() => (onCreate ? onCreate(query) : create(query))}
              style={{ textAlign: 'left', background: 'none', border: 'none', padding: '4px 2px', cursor: 'pointer', fontSize: 13, color: '#3182ce' }}>
              Create “{query}”
            </button>
          )}
        </div>
      )}
      {error && <div style={{ fontSize: 12, color: '#c53030', marginTop: 4 }}>{error}</div>}
    </div>
  );
}
