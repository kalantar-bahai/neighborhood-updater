'use client';

import { useEffect, useRef, useState } from 'react';
import type { PersonDetails, PersonSummary, RoleHolding } from '@/lib/clusterNotebook';
import { adminRead, adminWrite } from '@/lib/apiClient';
import { endRoleConfirm, holdingLabel } from '@/lib/admin';
import PlaceRolePicker, { type PlaceRole } from './PlaceRolePicker';
import { PersonView, personBeforeDetails, personFromDetails, type PersonDetailsLoad } from '../PersonView';
import { BLUE, BTN } from './styles';
import InviteStep, { firstNameOf, useInviteStep } from '../access/InviteStep';
import { individualDisplayName, PersonDetailsEditor } from '@kalantar-bahai/activity-ui';

type Loaded = { details: PersonDetails | null; roles: RoleHolding[] };
// The "+ role" form: the picker's current choice (null until place and role are both chosen) and the save flag.
type Form = { value: PlaceRole | null; saving: boolean };

const NEW_FORM: Form = { value: null, saving: false };

// One person open in Admin → Roles, with their roles (add, end) and Edit details. The caller keys it by person, so a new
// person starts afresh. A tap on their name closes them, as on a nucleus's People card (owner 2026-12-14); a note typed
// and not saved asks first (Q194). onClose(changed): whether anything changed while they were open (a role, an edit, a
// move, a hide, a delete, or they were just added), so the list is read again. onTrack: both, as they change, for the
// card, which may close them some other way (another person tapped, a filter changed) and must still ask and re-read.
export type PanelTrack = { changed: boolean; dirty: boolean };
export default function AdminPersonPanel({ cluster, person, isNew = false, onClose, onTrack, onLoaded, extra, dot }: {
  cluster: string; person: { individual: PersonSummary }; isNew?: boolean; onClose: (changed: boolean) => void;
  onTrack: (t: PanelTrack) => void;
  // Their details are in (or failed): the list stops aligning them.
  onLoaded?: () => void;
  // The list's own lines about them (People not in SRP: when added, tags, why not deletable), first in the panel.
  extra?: React.ReactNode;
  // The list's own status dot for the header (People not in SRP: yellow while on its way).
  dot?: React.ReactNode;
}) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [form, setForm] = useState<Form | null>(null);
  const [ending, setEnding] = useState<string | null>(null); // role id whose end request is in flight
  // Edit details (#373): the same editor as everywhere, without a nucleus, as from Home search.
  const [editing, setEditing] = useState<{ readOnly: boolean } | null>(null);
  const id = person.individual.id;
  // Closed: a late reply is dropped.
  const live = useRef(true);
  const t = useRef<PanelTrack>({ changed: isNew, dirty: false });
  const mark = (patch: Partial<PanelTrack>) => { t.current = { ...t.current, ...patch }; onTrack(t.current); };

  // After details arrive their name is used, so a name changed in Edit details shows here at once.
  const name = loaded?.details ? individualDisplayName(loaded.details.individual) : individualDisplayName(person.individual);
  // No details from cluster-notebook (the caller may not read them) shows no details block.
  const load: PersonDetailsLoad = loading ? { status: 'loading' } : loaded?.details ? { status: 'ready', details: loaded.details } : null;
  const basics = loaded?.details ? personFromDetails(loaded.details) : personBeforeDetails(id, name, person.individual.inSrp);

  // Reads by id, never by name. A promise chain, not async/await: react-hooks/set-state-in-effect then sees that no
  // state is set at once.
  const read = () => adminRead(`/api/admin/person?id=${encodeURIComponent(id)}`, "Couldn't load this person").then(({ data, error }) => {
    if (!live.current) return;
    setLoading(false);
    onLoaded?.();
    if (error) { setError(error); return; }
    setLoaded({ details: data.details, roles: data.roles });
  });
  useEffect(() => {
    live.current = true;
    void read();
    return () => { live.current = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per person (the caller keys this by person)
  }, [id]);

  const close = () => {
    if (t.current.dirty && !window.confirm('Discard your changes?')) return;
    mark({ dirty: false });
    live.current = false;
    onClose(t.current.changed);
  };

  const endRole = async (h: RoleHolding) => {
    if (!window.confirm(endRoleConfirm(name, h))) return;
    if (ending) return;
    setError(''); setEnding(h.id);
    const { error } = await adminWrite('/api/admin/roles', 'DELETE', { roleId: h.id }, "Couldn't end the role");
    if (!live.current) return;
    if (error) { setError(error); setEnding(null); return; }
    mark({ changed: true });
    await read();
    if (live.current) setEnding(null);
  };

  const openForm = () => { setError(''); setForm({ ...NEW_FORM }); };

  // The invite step after a role is added (#673, Q314): InviteStep shows it only for a role that grants access.
  const invite = useInviteStep();
  const saveRole = async () => {
    if (!form?.value || form.saving) return;
    const picked = form.value;
    setError('');
    setForm(f => f && { ...f, saving: true });
    const { error } = await adminWrite('/api/admin/roles', 'POST',
      { individualId: id, role: picked.role, entityId: picked.entityId }, "Couldn't add the role");
    if (!live.current) return;
    if (error) { setError(error); setForm(f => f && { ...f, saving: false }); return; }
    setForm(null);
    mark({ changed: true });
    invite.offer({ id, firstName: firstNameOf(name) }, picked.role, { entityId: picked.entityId });
    await read();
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
    <>
      <PersonView person={basics} details={load} onOpenDetails={readOnly => setEditing({ readOnly })}
        onChanged={what => { mark({ changed: true }); if (what === 'gone') { live.current = false; onClose(true); } else void read(); }}
        onNotesDirty={d => mark({ dirty: d })}
        onHeaderClick={close} dot={dot}>
        {extra}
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
            {invite.step && <InviteStep key={invite.step.key} cluster={cluster} step={invite.step} />}
          </div>
        )}
        {error && <div style={{ color: '#c53030', fontSize: 13 }}>{error}</div>}
      </PersonView>
      {editing && loaded?.details && (
        <PersonDetailsEditor nucleus={null} details={loaded.details} inSrp={loaded.details.individual.inSrp} readOnly={editing.readOnly}
          householdSize={loaded.details.individual.household?.members.length ?? 0}
          // Read them again, so the name, details and anything the save changed show at once.
          onSaved={() => { mark({ changed: true }); void read(); }} onClose={() => setEditing(null)} />
      )}
    </>
  );
}
