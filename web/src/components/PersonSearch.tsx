'use client';
import PersonChoice, { type ChoiceFields } from './PersonChoice';

import { useState } from 'react';
import type { Household } from '@/lib/clusterNotebook';
import type { OwnerShown } from '@/lib/participation';
import { AddPersonButton } from './people/AddPersonButton';
import { useDebouncedSearch } from './useDebouncedSearch';

// made: just made with Add person (Q208); a search result or an "Already here?" pick is not.
type Found = { id: string; name: string; place: string; homeNucleus: string | null; household?: Household | null; made?: boolean } & ChoiceFields;

// Search everyone in the cluster (name and place path); someone not found is added with "Add “name”…" (Q195): the one
// Add person form, with the typed name and this nucleus, after which they are picked. allowCreate false hides it;
// require 'srp' (classes, groups, study circles) asks for what SRP needs.
// With onCancel, Esc and a Cancel button close it (owner, 2026-12-01, #205); closing unmounts it, so what was typed
// is gone.
export default function PersonSearch({ at, hiddenIds, onPick, onCancel, placeholder = 'Find a person in this cluster…', allowCreate = true, require }: {
  // A nucleus's name, or the place they came to (#496).
  at: string | OwnerShown; hiddenIds: string[]; onPick: (p: Found) => void; onCancel?: () => void; placeholder?: string; allowCreate?: boolean;
  require?: 'srp';
}) {
  const owner: OwnerShown = typeof at === 'string' ? { nucleus: at } : at;
  const [input, setInput] = useState('');
  const [results, setResults] = useState<Found[]>([]);
  const [more, setMore] = useState(false);
  const [error, setError] = useState('');

  useDebouncedSearch<Found>(input, owner, {
    found: (people, more) => { setResults(people); setMore(more); setError(''); },
    failed: setError,
  });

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
            <AddPersonButton name={query} {...('nucleus' in owner ? { nucleus: owner.nucleus } : { cluster: owner.cluster })} require={require}
              // Their name stays in the box, so they're found: if the next step fails, a retry picks them, never a second add.
              onPicked={p => { setInput(p.name); setResults([]); onPick({ id: p.id, name: p.name, place: p.nucleus ?? '', homeNucleus: p.nucleus, inSrp: p.inSrp, made: p.made }); }} />
          )}
        </div>
      )}
      {error && <div style={{ fontSize: 12, color: '#c53030', marginTop: 4 }}>{error}</div>}
    </div>
  );
}
