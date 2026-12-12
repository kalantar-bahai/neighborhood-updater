'use client';

import { useRef, useState } from 'react';
import type { PersonDetails, PersonSummary, RoleHolding } from '@/lib/clusterNotebook';
import { adminRead, adminWrite } from '@/lib/apiClient';
import { endRoleConfirm, holdingLabel } from '@/lib/admin';
import { individualDisplayName } from '@/lib/personName';
import RolesList from './RolesList';
import { relist } from '@/lib/adminRolesList';
import PlaceRolePicker, { type PlaceRole } from './PlaceRolePicker';
import { PersonView, personBeforeDetails, personFromDetails, type PersonDetailsLoad } from '../PersonView';
import { PersonDetailsEditor } from '../people/PersonDetailsEditor';
import CollapsibleCard from '../CollapsibleCard';
import { BLUE, BTN } from './styles';

type Loaded = { details: PersonDetails | null; roles: RoleHolding[] };
// The "+ role" form: the picker's current choice (null until place and role are both chosen) and the save flag.
type Form = { value: PlaceRole | null; saving: boolean };

const NEW_FORM: Form = { value: null, saving: false };

// Roles on one person at a time. The card is keyed by cluster in
// AdminClient, so switching cluster remounts it and clears the pick and any open form.
export default function RolesCard({ cluster }: { cluster: string }) {
  const [open, setOpen] = useState(true);
  // The list is read only once the card has been opened (its body may be kept while closed).
  const [opened, setOpened] = useState(open);
  const [person, setPerson] = useState<{ individual: PersonSummary } | null>(null);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState<Form | null>(null);
  const [ending, setEnding] = useState<string | null>(null); // role id whose end request is in flight
  // Edit details (#373): the same editor as everywhere, without a nucleus, as from Home search.
  const [editing, setEditing] = useState<{ readOnly: boolean } | null>(null);

  // Id of the person now picked. A reply for anyone else is dropped, so a late answer for A never lands under B.
  const pickedId = useRef<string | null>(null);

  // After details arrive their name is used, so a name changed in Edit details shows here at once.
  const name = loaded?.details ? individualDisplayName(loaded.details.individual) : person ? individualDisplayName(person.individual) : '';
  // No details from cluster-notebook (the caller may not read them) shows no details block.
  const load: PersonDetailsLoad = loading ? { status: 'loading' } : loaded?.details ? { status: 'ready', details: loaded.details } : null;
  const basics = loaded?.details ? personFromDetails(loaded.details)
    : person ? personBeforeDetails(person.individual.id, name, person.individual.inSrp) : null;

  // Reads by id, never by name. Returns whether it worked.
  const read = async (id: string): Promise<boolean> => {
    const { data, error } = await adminRead(`/api/admin/person?id=${encodeURIComponent(id)}`, "Couldn't load this person");
    if (pickedId.current !== id) return false;
    if (error) { setError(error); return false; }
    setLoaded({ details: data.details, roles: data.roles });
    return true;
  };

  const pick = async (p: { individual: PersonSummary }) => {
    pickedId.current = p.individual.id;
    setEditing(null);
    setPerson(p); setEnding(null); setLoaded(null); setError(''); setForm(null); setLoading(true);
    await read(p.individual.id);
    if (pickedId.current === p.individual.id) setLoading(false);
  };

  // A note typed and not saved (Q194): Change asks first.
  const notesDirty = useRef(false);
  // Something changed while they were open (a role, an edit, a move, a hide, a delete, or they were just added): the list
  // is read again on the way back (relist), keeping its filters, search and place; otherwise it isn't.
  const changed = useRef(false);
  const [listVersion, setListVersion] = useState(0);
  const changePerson = () => {
    if (notesDirty.current && !window.confirm('Discard your changes?')) return;
    notesDirty.current = false;
    if (relist(changed.current, 0).reread) setListVersion(v => v + 1);
    changed.current = false;
    pickedId.current = null; setEditing(null); setEnding(null); setPerson(null); setLoaded(null); setError(''); setForm(null); };

  const endRole = async (h: RoleHolding) => {
    if (!person || !window.confirm(endRoleConfirm(name, h))) return;
    if (ending) return;
    const id = person.individual.id;
    setError(''); setEnding(h.id);
    const { error } = await adminWrite('/api/admin/roles', 'DELETE', { roleId: h.id }, "Couldn't end the role");
    if (pickedId.current !== id) return;
    if (error) { setError(error); setEnding(null); return; }
    changed.current = true;
    await read(id);
    if (pickedId.current === id) setEnding(null);
  };

  const openForm = () => { setError(''); setForm({ ...NEW_FORM }); };

  const saveRole = async () => {
    if (!person || !form?.value || form.saving) return;
    const id = person.individual.id;
    setError('');
    setForm(f => f && { ...f, saving: true });
    const { error } = await adminWrite('/api/admin/roles', 'POST',
      { individualId: id, role: form.value.role, entityId: form.value.entityId }, "Couldn't add the role");
    if (pickedId.current !== id) return;
    if (error) { setError(error); setForm(f => f && { ...f, saving: false }); return; }
    setForm(null);
    changed.current = true;
    await read(id);
  };

  const formView = (f: Form) => (
    <div style={{ border: '1px solid #e2e8f0', borderRadius: 6, padding: 8, marginTop: 8, display: 'flex', flexDirection: 'column', gap: 8 }}>
      <PlaceRolePicker cluster={cluster} onChange={v => setForm(x => x && { ...x, value: v && v !== 'none' ? v : null })} />
      <div style={{ display: 'flex', gap: 8 }}>
        <button type="button" disabled={!f.value || f.saving} onClick={saveRole}
          style={{ ...BTN, ...BLUE, opacity: !f.value || f.saving ? 0.5 : 1 }}>
          {f.saving ? 'Saving…' : 'Save'}
        </button>
        <button type="button" disabled={f.saving} onClick={() => { setForm(null); setError(''); }} style={BTN}>Cancel</button>
      </div>
    </div>
  );

  return (
    <CollapsibleCard
      title="Roles"
      open={open}
      onToggle={() => { setOpen(o => !o); setOpened(true); }}
      keepBody
    >
      {/* Kept while someone is open, so going back finds the same filters, search and place in the list. */}
      <RolesList cluster={cluster} hidden={Boolean(person && basics)} active={opened} version={listVersion}
        onPick={(p, isNew) => { changed.current = isNew; void pick(p); }} />
      {!person || !basics ? null : (
        <PersonView person={basics} details={load} onOpenDetails={readOnly => setEditing({ readOnly })}
          onChanged={what => { changed.current = true; if (what === 'gone') changePerson(); else void read(person.individual.id); }} onNotesDirty={d => { notesDirty.current = d; }}
          action={<button type="button" onClick={changePerson} style={{ ...BTN, border: 'none', background: 'none', color: '#2b6cb0', minHeight: 36 }}>Change</button>}>
          {loaded && (
            <div className="pd-section" style={{ gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <div className="pd-section-label">Roles{loaded.roles.length > 0 && ` · ${loaded.roles.length}`}</div>
                {!form && (
                  <button type="button" onClick={openForm}
                    style={{ ...BTN, border: '1px solid #3182ce', color: '#2b6cb0', fontWeight: 600, minHeight: 32 }}>+ Add role</button>
                )}
              </div>
              {loaded.roles.length === 0 && <div className="pd-muted">No roles.</div>}
              {loaded.roles.length > 0 && (
                <div style={{ border: '1px solid #e2e8f0', borderRadius: 8, overflow: 'hidden' }}>
                  {loaded.roles.map((h, i) => (
                    <div key={h.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '4px 4px 4px 12px', borderTop: i > 0 ? '1px solid #edf2f7' : undefined }}>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 1, flexGrow: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 14, fontWeight: 600 }}>{holdingLabel(h)}</div>
                        {h.entity && <div style={{ fontSize: 12, color: '#4a5568' }}>{h.entity.name}</div>}
                      </div>
                      <button type="button" onClick={() => endRole(h)} aria-label={endRoleConfirm(name, h)} title="End this role" disabled={ending !== null}
                        style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 13, color: '#c53030', minWidth: 44, minHeight: 44, padding: '0 8px', opacity: ending !== null ? 0.4 : 1 }}>
                        {ending === h.id ? 'Ending…' : 'End'}
                      </button>
                    </div>
                  ))}
                </div>
              )}
              {form && formView(form)}
            </div>
          )}
          {error && <div style={{ color: '#c53030', fontSize: 13 }}>{error}</div>}
        </PersonView>
      )}
      {editing && person && loaded?.details && (
        <PersonDetailsEditor nucleus={null} details={loaded.details} inSrp={loaded.details.individual.inSrp} readOnly={editing.readOnly}
          householdSize={loaded.details.individual.household?.members.length ?? 0}
          // Read them again, so the name, details and anything the save changed show at once.
          onSaved={() => { changed.current = true; void read(person.individual.id); }} onClose={() => setEditing(null)} />
      )}
    </CollapsibleCard>
  );
}
