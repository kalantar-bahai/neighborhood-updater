import { useState } from 'react';
import { readJson, sendJson } from '@/lib/apiClient';
import { figureTyped, placeTotal, type PlaceData, type PlacePatch, type PlaceTotalKey } from '@/lib/place';
import { Field } from '../detail/fields';

// A place's own fields (#496), each saved on leaving it. Only that field is sent, and only that field is taken from the
// answer, so a slow answer never undoes an edit made to another one meanwhile.
type Saved = (change: Partial<PlaceData>) => void;
const ERROR: React.CSSProperties = { fontSize: 13, color: '#c53030' };

function useSave(id: string, shown: string, saved: (p: PlaceData) => void) {
  // What is typed and not saved yet; null shows what is saved.
  const [typed, setTyped] = useState<string | null>(null);
  const [error, setError] = useState('');
  async function save(patch: PlacePatch) {
    setError('');
    try {
      const { place } = await readJson(await sendJson('/api/place', 'PATCH', { id, ...patch }), "Couldn't save that change.") as { place: PlaceData };
      saved(place);
      // Something typed since stays.
      setTyped(now => (now === typed ? null : now));
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Couldn't save that change.");
    }
  }
  return { value: typed ?? shown, typed, setTyped, error, setError, save };
}

// The place's Total Population or Total Households, edited where the user may.
export function PlaceTotal({ place, field, label, onSaved }: { place: PlaceData; field: PlaceTotalKey; label: string; onSaved: Saved }) {
  const { value, note } = placeTotal(place, field);
  const f = useSave(place.id, value, p => onSaved(field === 'population' ? { population: p.population, populationNote: p.populationNote } : { households: p.households, householdsNote: p.householdsNote }));
  function leave() {
    if (f.typed === null) return;
    const n = figureTyped(f.typed);
    if (n === undefined) { f.setError('Enter a whole number.'); return; }
    if (n === (figureTyped(value) ?? null)) { f.setTyped(null); f.setError(''); return; }
    void f.save({ [field]: n });
  }
  if (!place.canEditFields) return <Field label={label} value={value} note={note} readonly />;
  return (
    <div>
      <Field label={label} value={f.value} note={f.typed === null ? note : null} onChange={f.setTyped} onBlur={leave} />
      {f.error && <div role="alert" style={ERROR}>{f.error}</div>}
    </div>
  );
}

export function PlaceNarrative({ placeId, value, onSaved }: { placeId: string; value: string; onSaved: Saved }) {
  const f = useSave(placeId, value, p => onSaved({ narrative: p.narrative }));
  function leave() {
    if (f.typed === null) return;
    if (f.typed === value) { f.setTyped(null); return; }
    void f.save({ narrative: f.typed.trim() ? f.typed : null });
  }
  return (
    <div className="field">
      <textarea aria-label="Narrative" rows={6} value={f.value} onChange={e => f.setTyped(e.target.value)} onBlur={leave} />
      {f.error && <div role="alert" style={ERROR}>{f.error}</div>}
    </div>
  );
}
