import { useState } from 'react';
import { readJson, sendJson } from '@/lib/apiClient';
import { figureTyped, hiddenMembersQuestion, ORGANIZATIONS, organizationLabel, placeTotal, type Organization, type PlaceData, type PlacePatch, type PlaceTotalKey } from '@/lib/place';
import { contactDot, contactSyncNote, sendsAgain } from '@/lib/contactSync';
import { FROM_SRP_DOT } from '@/lib/srp';
import { ColorDot } from '../SrpBadge';
import { Note } from '../people/FieldNote';
import { Field, SelectField } from '../detail/fields';
import { Links } from '../people/Shown';
import { MUTED } from './PlaceList';

// A place's own fields (#496), each saved on leaving it. Only that field is sent, and only that field is taken from the
// answer, so a slow answer never undoes an edit made to another one meanwhile.
type Saved = (change: Partial<PlaceData>) => void;
const ERROR: React.CSSProperties = { fontSize: 13, color: '#c53030' };

function useSave(id: string, shown: string, saved: (p: PlaceData) => void) {
  // What is typed and not saved yet; null shows what is saved.
  const [typed, setTyped] = useState<string | null>(null);
  const [error, setError] = useState('');
  // sent: what was typed or chosen; whether it was saved.
  async function save(patch: PlacePatch, sent: string | null = typed): Promise<boolean> {
    setError('');
    try {
      const { place } = await readJson(await sendJson('/api/place', 'PATCH', { id, ...patch }), "Couldn't save that change.") as { place: PlaceData };
      saved(place);
      // Something typed since stays.
      setTyped(now => (now === sent ? null : now));
      return true;
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Couldn't save that change.");
      return false;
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

// A locality's organization, changed at once; a refused choice goes back to what is saved.
export function PlaceOrganization({ place, label, onSaved }: { place: PlaceData; label: string; onSaved: Saved }) {
  const f = useSave(place.id, place.organization ?? '', p => onSaved({ organization: p.organization, organizationNote: p.organizationNote }));
  const dot = f.typed === null && place.organizationNote && <ColorDot dot={FROM_SRP_DOT} />;
  if (!place.canEditOrganization) return <Field label={label} labelExtra={dot} value={organizationLabel(place.organization)} readonly />;
  async function choose(next: string) {
    const organization = (next || null) as Organization | null;
    const question = hiddenMembersQuestion(organization, place.assembly?.members.length ?? 0);
    if (question && !window.confirm(question)) return;
    f.setTyped(next);
    if (!await f.save({ organization }, next)) f.setTyped(now => (now === next ? null : now));
  }
  return (
    <div>
      <SelectField label={label} labelExtra={dot} value={f.value} options={['', ...ORGANIZATIONS.map(([key]) => key)]} optionLabel={o => organizationLabel(o) || '—'} onChange={next => void choose(next)} />
      {f.error && <div role="alert" style={ERROR}>{f.error}</div>}
    </div>
  );
}

// A locality's contact email or phone: a box where the user may change it, a link for others.
export function PlaceContact({ place, field, label, onSaved }: { place: PlaceData; field: 'contactEmail' | 'contactPhone'; label: string; onSaved: Saved }) {
  const email = field === 'contactEmail';
  const value = place[field] ?? '';
  const note = email ? place.contactEmailNote : place.contactPhoneNote;
  const sync = email ? place.contactEmailSync : place.contactPhoneSync;
  const ours = !!value && !note;
  const f = useSave(place.id, value, p => onSaved(email ? { contactEmail: p.contactEmail, contactEmailNote: p.contactEmailNote, contactEmailSync: p.contactEmailSync }
    : { contactPhone: p.contactPhone, contactPhoneNote: p.contactPhoneNote, contactPhoneSync: p.contactPhoneSync }));
  // Not beside something typed and not saved yet: it is about the saved value. The dot has the words (#532); what someone
  // must act on (a conflict, a refusal, a failure) is also spelled out under the field.
  const saved = f.typed === null;
  const dot = saved && <ColorDot dot={contactDot(sync, { value: value || null, fromSrp: !!note })} />;
  const syncNote = contactSyncNote(sync, { value: value || null, ours });
  const state = saved && <Note id={`${field}-sync`} note={syncNote?.tone === 'error' ? syncNote : null} />;
  if (!place.canEditContact) return (
    <div className="field">
      <label style={{ display: 'inline-flex', alignItems: 'center' }}>{label}{dot}</label>
      <div style={{ fontSize: 14, overflowWrap: 'anywhere' }}>{value ? <Links values={[value]} kind={email ? 'mailto' : 'tel'} /> : <span style={MUTED}>Not recorded</span>}</div>
      {state}
    </div>
  );
  function leave() {
    if (f.typed === null) return;
    const next = f.typed.trim();
    // Back to what is saved: nothing to send, and the last refusal goes.
    if (next === value && !sendsAgain(sync, ours)) { f.setTyped(null); f.setError(''); return; }
    void f.save({ [field]: next || null });
  }
  return (
    <div>
      <Field label={label} labelExtra={dot} type={email ? 'email' : 'tel'} value={f.value} onChange={f.setTyped} onBlur={leave} />
      {state}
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
