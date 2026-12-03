'use client';

import { useEffect, useState } from 'react';
import type { AdminPlace, AgeCategory, ItemDefinition } from '@/lib/clusterNotebook';
import { adminRead, adminWrite } from '@/lib/apiClient';
import {
  KIND_LABELS, emptyDefinitionForm, hasOptions, moveDefinition, programRef, roleChoices, toDefinitionForm, toDefinitionInput, validateDefinition,
  type DefinitionErrors, type DefinitionForm,
} from '@/lib/itemDefinitions';
import { AGE_LABELS } from '@/lib/people';
import type { ItemDisplay, ItemKind } from '@/lib/personEdit';
import CollapsibleCard from '../CollapsibleCard';
import TagsToFix from './TagsToFix';
import Modal from '../Modal';
import { useVisibleArea } from '../useVisibleArea';
import PlaceTree from './PlaceTree';
import { BLUE, BTN, INPUT, SMALL_BTN, TAG } from './styles';

// Comment item definitions for one cluster (person edit stage 2a): the live ones in order, with up/down, Edit and
// + Add item; retired ones under their own twisty, with Restore. Keyed by cluster in AdminClient.

const LABEL: React.CSSProperties = { fontSize: 13, fontWeight: 600, color: '#2d3748' };
const FIELD: React.CSSProperties = { display: 'flex', flexDirection: 'column', gap: 6 };
const FIELDSET: React.CSSProperties = { ...FIELD, border: 0, padding: 0, margin: 0 };
const ERROR: React.CSSProperties = { fontSize: 13, color: '#c53030' };
const CHECK: React.CSSProperties = { display: 'flex', alignItems: 'center', gap: 6, fontSize: 14 };
const AGES = Object.keys(AGE_LABELS) as AgeCategory[];

type Editing = { id: string | null; form: DefinitionForm; valueCount: number; options: Set<string> };

export default function ItemsCard({ cluster }: { cluster: string }) {
  const [open, setOpen] = useState(false);
  const [defs, setDefs] = useState<ItemDefinition[] | null>(null);
  const [places, setPlaces] = useState<AdminPlace[] | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [showRetired, setShowRetired] = useState(false);

  const load = async () => {
    const { data, error } = await adminRead(`/api/admin/items?cluster=${encodeURIComponent(cluster)}`, "Couldn't load the items");
    if (error) { setError(error); return; }
    setDefs(data.definitions);
  };
  useEffect(() => {
    if (!open || defs !== null) return;
    let live = true;
    void adminRead(`/api/admin/items?cluster=${encodeURIComponent(cluster)}`, "Couldn't load the items").then(({ data, error }) => {
      if (!live) return;
      if (error) setError(error); else setDefs(data.definitions);
    });
    return () => { live = false; };
  }, [open, defs, cluster]);
  // Its own effect: a reply here must not be dropped when the definitions arrive first.
  useEffect(() => {
    if (!open || places !== null) return;
    let live = true;
    void adminRead(`/api/admin/places?cluster=${encodeURIComponent(cluster)}`, "Couldn't load places").then(({ data }) => {
      if (live && data) setPlaces(data.places);
    });
    return () => { live = false; };
  }, [open, places, cluster]);

  const liveDefs = (defs ?? []).filter(d => !d.retired).sort((a, b) => a.position - b.position);
  const retired = (defs ?? []).filter(d => d.retired);

  const act = async (run: () => Promise<{ error?: string }>) => {
    if (busy) return;
    setBusy(true); setError('');
    const { error } = await run();
    if (error) setError(error);
    await load();
    setBusy(false);
  };
  const move = (id: string, dir: -1 | 1) => act(async () => {
    for (const m of moveDefinition(liveDefs, id, dir)) {
      const { error } = await adminWrite('/api/admin/items', 'PATCH', { cluster, id: m.id, input: m.input }, "Couldn't move the item");
      if (error) return { error };
    }
    return {};
  });
  const setRetired = (d: ItemDefinition, action: 'retire' | 'restore') => {
    if (action === 'retire' && !window.confirm(`Retire "${d.name}"?`)) return;
    void act(() => adminWrite('/api/admin/items', 'PATCH', { cluster, id: d.id, action }, "Couldn't change the item"));
  };

  const startNew = () => {
    const last = liveDefs.at(-1)?.position ?? 0;
    setEditing({ id: null, form: emptyDefinitionForm(last + 1), valueCount: 0, options: new Set() });
  };
  const startEdit = (d: ItemDefinition) => setEditing({ id: d.id, form: toDefinitionForm(d), valueCount: d.valueCount, options: new Set(d.options.map(o => o.key)) });

  return (
    <CollapsibleCard title="Items" open={open} onToggle={() => setOpen(o => !o)}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {defs === null && !error && <div style={{ fontSize: 12, color: '#718096' }}>Loading…</div>}
        {defs !== null && liveDefs.length === 0 && <div className="pd-muted">No items.</div>}
        {liveDefs.length > 0 && (
          <div style={{ border: '1px solid #e2e8f0', borderRadius: 8, overflow: 'hidden' }}>
            {liveDefs.map((d, i) => (
              <div key={d.id} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '4px 4px 4px 12px', borderTop: i > 0 ? '1px solid #edf2f7' : undefined }}>
                <div style={{ flexGrow: 1, minWidth: 0, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
                  <span style={{ fontSize: 14, fontWeight: 600 }}>{d.name}</span>
                  <span style={TAG}>{KIND_LABELS[d.kind]}</span>
                  {d.srpTag && <span style={TAG}>{d.srpTag}</span>}
                </div>
                <button type="button" disabled={busy || i === 0} aria-label={`Move ${d.name} up`} onClick={() => move(d.id, -1)} style={{ ...BTN, minWidth: 36, minHeight: 36, opacity: i === 0 ? 0.3 : 1 }}>↑</button>
                <button type="button" disabled={busy || i === liveDefs.length - 1} aria-label={`Move ${d.name} down`} onClick={() => move(d.id, 1)} style={{ ...BTN, minWidth: 36, minHeight: 36, opacity: i === liveDefs.length - 1 ? 0.3 : 1 }}>↓</button>
                <button type="button" disabled={busy} onClick={() => startEdit(d)} style={{ ...BTN, minHeight: 36 }}>Edit</button>
              </div>
            ))}
          </div>
        )}
        {defs !== null && (
          <button type="button" disabled={busy} onClick={startNew}
            style={{ ...BTN, border: '1px solid #3182ce', color: '#2b6cb0', fontWeight: 600, minHeight: 32, alignSelf: 'flex-start' }}>+ Add item</button>
        )}
        {retired.length > 0 && (
          <div>
            <button type="button" onClick={() => setShowRetired(s => !s)} aria-expanded={showRetired}
              style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', fontSize: 13, color: '#4a5568' }}>
              <span style={{ fontSize: 11, marginRight: 6 }}>{showRetired ? '▼' : '▶'}</span>Retired · {retired.length}
            </button>
            {showRetired && retired.map(d => (
              <div key={d.id} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '4px 0 4px 18px' }}>
                <span style={{ flexGrow: 1, fontSize: 14, color: '#718096' }}>{d.name}</span>
                <button type="button" disabled={busy} onClick={() => setRetired(d, 'restore')} style={{ ...BTN, minHeight: 36 }}>Restore</button>
              </div>
            ))}
          </div>
        )}
        <TagsToFix cluster={cluster} />
        {error && <div role="alert" style={ERROR}>{error}</div>}
      </div>
      {editing && (
        <DefinitionEditor cluster={cluster} editing={editing} places={places}
          onRetire={editing.id ? () => { const d = liveDefs.find(x => x.id === editing.id); setEditing(null); if (d) setRetired(d, 'retire'); } : undefined}
          onDone={() => { setEditing(null); void load(); }} onCancel={() => setEditing(null)} />
      )}
    </CollapsibleCard>
  );
}

function DefinitionEditor({ cluster, editing, places, onDone, onCancel, onRetire }: {
  cluster: string; editing: Editing; places: AdminPlace[] | null;
  onDone: () => void; onCancel: () => void; onRetire?: () => void;
}) {
  const area = useVisibleArea();
  const [form, setForm] = useState(editing.form);
  const [errors, setErrors] = useState<DefinitionErrors>({});
  const [failure, setFailure] = useState('');
  const [saving, setSaving] = useState(false);
  const [placeFilter, setPlaceFilter] = useState('');
  const [addingPlace, setAddingPlace] = useState(false);
  const set = <K extends keyof DefinitionForm>(key: K, value: DefinitionForm[K]) => {
    setForm(f => ({ ...f, [key]: value }));
    setErrors(e => ({ ...e, [key]: undefined }));
  };
  const dirty = JSON.stringify(toDefinitionInput(form)) !== JSON.stringify(toDefinitionInput(editing.form));
  const pickable = (places ?? []).filter(p => p.type === 'locality' || p.type === 'nucleus');
  const placeName = (id: string) => places?.find(p => p.id === id)?.name ?? '…';

  const close = () => { if (!dirty || window.confirm('Discard your changes?')) onCancel(); };
  const save = async () => {
    if (saving) return;
    const found = validateDefinition(form);
    setErrors(found);
    if (Object.keys(found).length) return;
    setSaving(true); setFailure('');
    const input = toDefinitionInput(form);
    const { error } = editing.id
      ? await adminWrite('/api/admin/items', 'PATCH', { cluster, id: editing.id, input }, "Couldn't save the item")
      : await adminWrite('/api/admin/items', 'POST', { cluster, input }, "Couldn't save the item");
    setSaving(false);
    if (error) { setFailure(error); return; }
    onDone();
  };

  const roles = (key: 'see' | 'edit', legend: string) => {
    const all = key === 'see' ? form.seeAll : form.editAll;
    const list = key === 'see' ? form.seeRoles : form.editRoles;
    const allKey = key === 'see' ? 'seeAll' : 'editAll';
    const listKey = key === 'see' ? 'seeRoles' : 'editRoles';
    return (
      <fieldset style={FIELDSET}>
        <legend style={{ ...LABEL, padding: 0, marginBottom: 6 }}>{legend}</legend>
        <label style={CHECK}><input type="radio" name={`item-${key}`} checked={all} disabled={saving} onChange={() => set(allKey, true)} />Anyone who can edit the person</label>
        <label style={CHECK}><input type="radio" name={`item-${key}`} checked={!all} disabled={saving} onChange={() => set(allKey, false)} />Only these roles</label>
        {!all && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 12px', paddingLeft: 22 }}>
            {roleChoices(list).map(r => (
              <label key={r.role} style={CHECK}>
                <input type="checkbox" checked={list.includes(r.role)} disabled={saving}
                  onChange={ev => set(listKey, ev.target.checked ? [...list, r.role] : list.filter(x => x !== r.role))} />{r.label}
              </label>
            ))}
          </div>
        )}
        {errors[listKey] && <div style={ERROR}>{errors[listKey]}</div>}
      </fieldset>
    );
  };

  return (
    <Modal portal area={area} onBackdropClick={close} onEscape={close} role="dialog" aria-modal="true" aria-labelledby="item-edit-title"
      style={{ background: 'white', borderRadius: 10, width: '100%', maxWidth: 480, maxHeight: '100%', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '12px 16px', borderBottom: '1px solid #e2e8f0' }}>
        <div id="item-edit-title" style={{ flexGrow: 1, fontWeight: 700, fontSize: 17 }}>{editing.id ? 'Edit item' : 'New item'}</div>
        <button type="button" disabled={saving} onClick={close} style={BTN}>Close</button>
      </div>
      <div style={{ overflowY: 'auto', padding: 16, display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={FIELD}>
          <label htmlFor="item-name" style={LABEL}>Name</label>
          <input id="item-name" value={form.name} maxLength={80} disabled={saving} autoComplete="off" style={INPUT} onChange={ev => set('name', ev.target.value)} />
          {errors.name && <div style={ERROR}>{errors.name}</div>}
        </div>

        <div style={FIELD}>
          <label htmlFor="item-kind" style={LABEL}>Kind</label>
          <select id="item-kind" value={form.kind} disabled={saving || editing.valueCount > 0} style={INPUT} onChange={ev => set('kind', ev.target.value as ItemKind)}>
            {(Object.keys(KIND_LABELS) as ItemKind[]).map(k => <option key={k} value={k}>{KIND_LABELS[k]}</option>)}
          </select>
        </div>

        {form.kind === 'PROGRAMS' && (
          <div style={FIELD}>
            <label htmlFor="item-display" style={LABEL}>Show as</label>
            <select id="item-display" value={form.display} disabled={saving} style={INPUT} onChange={ev => set('display', ev.target.value as ItemDisplay)}>
              <option value="CHECKBOXES">Checkboxes (a short, fixed list)</option>
              <option value="TAGS">Tags (type to find; people can add options)</option>
            </select>
          </div>
        )}

        {hasOptions(form.kind) && (
          <fieldset style={FIELDSET}>
            <legend style={{ ...LABEL, padding: 0, marginBottom: 6 }}>{form.kind === 'ENTRIES' ? 'Programs' : 'Options'}</legend>
            {form.options.map((o, i) => {
              const inUse = Boolean(o.key && editing.options.has(o.key) && editing.valueCount > 0);
              return (
                <div key={i} style={{ display: 'flex', gap: 6 }}>
                  <input aria-label={`Option ${i + 1}`} value={o.label} maxLength={80} disabled={saving} autoComplete="off" style={{ ...INPUT, flex: 2 }}
                    onChange={ev => set('options', form.options.map((x, j) => (j === i ? { ...x, label: ev.target.value } : x)))} />
                  <input aria-label={`Option ${i + 1} SRP tag`} placeholder="tag" value={o.srpTag} disabled={saving} autoComplete="off" style={{ ...INPUT, flex: 1 }}
                    onChange={ev => set('options', form.options.map((x, j) => (j === i ? { ...x, srpTag: ev.target.value } : x)))} />
                  <button type="button" disabled={saving || inUse} aria-label={`Remove option ${i + 1}`} onClick={() => set('options', form.options.filter((_, j) => j !== i))}
                    style={{ ...BTN, minWidth: 40, opacity: inUse ? 0.3 : 1 }}>✕</button>
                </div>
              );
            })}
            <button type="button" disabled={saving} onClick={() => set('options', [...form.options, { label: '', srpTag: '' }])}
              style={{ ...BTN, color: '#2b6cb0', alignSelf: 'flex-start' }}>+ Add option</button>
            {errors.options && <div style={ERROR}>{errors.options}</div>}
          </fieldset>
        )}

        {form.kind === 'ENTRIES' && (
          <fieldset style={FIELDSET}>
            <legend style={{ ...LABEL, padding: 0, marginBottom: 6 }}>Offered when adding</legend>
            <div style={{ fontSize: 13, color: '#718096' }}>Year · program · name · session (#). Combinations people already have are offered too.</div>
            {form.known.map((k, i) => {
              const setRow = (over: Partial<typeof k>) => set('known', form.known.map((x, j) => (j === i ? { ...x, ...over } : x)));
              return (
                <div key={i} style={{ display: 'flex', gap: 4 }}>
                  <input aria-label={`Offered ${i + 1} year`} inputMode="numeric" maxLength={4} placeholder="year" value={k.year} disabled={saving} autoComplete="off"
                    style={{ ...INPUT, flex: '0 0 62px', padding: '8px 6px' }} onChange={ev => setRow({ year: ev.target.value })} />
                  <select aria-label={`Offered ${i + 1} program`} value={k.program} disabled={saving} style={{ ...INPUT, flex: '1 1 0', minWidth: 0, padding: '8px 4px' }} onChange={ev => setRow({ program: ev.target.value })}>
                    <option value="" />
                    {form.options.map(o => programRef(o)).some(r => r === k.program) || !k.program ? null : <option value={k.program}>{k.program}</option>}
                    {form.options.map((o, j) => {
                      const ref = programRef(o);
                      return ref && o.label.trim() ? <option key={j} value={ref}>{o.label.trim()}</option> : null;
                    })}
                  </select>
                  <input aria-label={`Offered ${i + 1} name`} placeholder="name" value={k.name} maxLength={40} disabled={saving} autoComplete="off"
                    style={{ ...INPUT, flex: '1 1 0', minWidth: 0, padding: '8px 6px' }} onChange={ev => setRow({ name: ev.target.value })} />
                  <input aria-label={`Offered ${i + 1} session`} inputMode="numeric" maxLength={2} placeholder="#" value={k.session} disabled={saving} autoComplete="off"
                    style={{ ...INPUT, flex: '0 0 40px', padding: '8px 4px', textAlign: 'center' }} onChange={ev => setRow({ session: ev.target.value })} />
                  <button type="button" disabled={saving} aria-label={`Remove offered ${i + 1}`} onClick={() => set('known', form.known.filter((_, j) => j !== i))}
                    style={{ ...BTN, minWidth: 36, padding: '0 6px' }}>✕</button>
                </div>
              );
            })}
            <button type="button" disabled={saving}
              onClick={() => set('known', [...form.known, { year: String(new Date().getFullYear()), program: '', name: '', session: '' }])}
              style={{ ...BTN, color: '#2b6cb0', alignSelf: 'flex-start' }}>+ Add combination</button>
            <div style={{ fontSize: 13, color: '#718096' }}>A new program can be picked once it has a tag.</div>
            {errors.known && <div style={ERROR}>{errors.known}</div>}
          </fieldset>
        )}

        <fieldset style={FIELDSET}>
          <legend style={{ ...LABEL, padding: 0, marginBottom: 6 }}>For people in</legend>
          {form.places.length === 0 && <div style={{ fontSize: 14 }}>The whole cluster</div>}
          {form.places.map(id => (
            <div key={id} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 14 }}>
              <span style={{ flexGrow: 1 }}>{placeName(id)}</span>
              <button type="button" disabled={saving} aria-label={`Remove ${placeName(id)}`} onClick={() => set('places', form.places.filter(x => x !== id))} style={SMALL_BTN}>✕</button>
            </div>
          ))}
          {addingPlace ? (
            <>
              <PlaceTree places={places === null ? null : pickable.filter(p => !form.places.includes(p.id))} filter={placeFilter} onFilter={setPlaceFilter}
                onPick={p => { set('places', [...form.places, p.id]); setAddingPlace(false); setPlaceFilter(''); }} />
              <button type="button" onClick={() => { setAddingPlace(false); setPlaceFilter(''); }} style={{ ...BTN, alignSelf: 'flex-start' }}>Cancel</button>
            </>
          ) : (
            <button type="button" disabled={saving} onClick={() => setAddingPlace(true)} style={{ ...BTN, color: '#2b6cb0', alignSelf: 'flex-start' }}>+ Add place</button>
          )}
        </fieldset>

        <fieldset style={FIELDSET}>
          <legend style={{ ...LABEL, padding: 0, marginBottom: 6 }}>Ages</legend>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 12px' }}>
            {AGES.map(a => (
              <label key={a} style={CHECK}>
                <input type="checkbox" checked={form.ages.includes(a)} disabled={saving}
                  onChange={ev => set('ages', ev.target.checked ? [...form.ages, a] : form.ages.filter(x => x !== a))} />{AGE_LABELS[a]}
              </label>
            ))}
          </div>
          {form.ages.length === 0 && <div style={{ fontSize: 13, color: '#718096' }}>All ages</div>}
        </fieldset>

        {roles('see', 'Who can see')}
        {roles('edit', 'Who can edit')}

        <div style={FIELD}>
          <label htmlFor="item-tag" style={LABEL}>SRP tag</label>
          <input id="item-tag" placeholder="tag" value={form.srpTag} disabled={saving} autoComplete="off" style={INPUT} onChange={ev => set('srpTag', ev.target.value)} />
          {errors.srpTag && <div style={ERROR}>{errors.srpTag}</div>}
        </div>
        <div style={FIELD}>
          <label htmlFor="item-variants" style={LABEL}>Other spellings in SRP</label>
          <textarea id="item-variants" rows={3} value={form.srpVariants} disabled={saving} style={{ ...INPUT, fontFamily: 'inherit' }} onChange={ev => set('srpVariants', ev.target.value)} />
          {errors.srpVariants && <div style={ERROR}>{errors.srpVariants}</div>}
        </div>

        {onRetire && (
          <button type="button" disabled={saving} onClick={onRetire} style={{ ...BTN, color: '#c53030', alignSelf: 'flex-start' }}>Retire item</button>
        )}
      </div>
      <div style={{ borderTop: '1px solid #e2e8f0', padding: '10px 16px', display: 'flex', flexDirection: 'column', gap: 6 }}>
        {failure && <div role="alert" style={ERROR}>{failure}</div>}
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <button type="button" disabled={saving} onClick={close} style={{ ...BTN, fontSize: 15, padding: '8px 14px' }}>Cancel</button>
          <button type="button" disabled={saving || !dirty} onClick={save}
            style={{ ...BTN, ...BLUE, fontSize: 15, padding: '8px 18px', fontWeight: 600, opacity: saving || !dirty ? 0.6 : 1 }}>{saving ? 'Saving…' : 'Save'}</button>
        </div>
      </div>
    </Modal>
  );
}
