import type { PermissionSet } from '@/lib/clusterNotebook';
import { householdMove } from '@/lib/households';
import { revealOnOpen } from '@/lib/reveal';
import { RESIDENT, canEditRole, roleLabel, srpAtNote } from '@/lib/people';
import { HouseholdMoveNote } from '../HouseholdMoveNote';
import { btn, type Editing, type PendingMove } from './shared';

// A plain function, not a component: its <div> takes the place of the editor's button row, and React
// keeps that one element when they swap.
function confirmMove({ e, m, srpAt, saving, setPendingMove, finish }: {
  e: Editing; m: PendingMove; srpAt: string | null; saving: boolean;
  setPendingMove: (move: PendingMove | null) => void;
  finish: (target: Editing, move: PendingMove | null) => void;
}) {
  const hm = householdMove(e.household, e.id);
  return (
      <div ref={revealOnOpen} style={{ border: '1px solid #bee3f8', background: '#ebf8ff', borderRadius: 6, padding: 8, fontSize: 13, display: 'flex', flexDirection: 'column', gap: 4 }}>
        <div style={{ fontWeight: 600 }}>{m.kind === 'in' ? `Move ${e.name} here?` : `Move ${e.name} out of ${m.oldName}?`}</div>
        <div>{m.kind === 'in' ? `Lives in: ${e.placePath || 'not recorded'}` : `To: ${m.to.path}`}</div>
        {m.kind === 'in' && srpAtNote(srpAt) && <div>{srpAtNote(srpAt)}</div>}
        {m.oldRoles.length > 0 && (
          <>
            <div>
              {e.name} is {m.oldRoles.map(r => `${roleLabel(r).label} ${roleLabel(r).icon ?? ''}`.trim()).join(' and ')}{' '}
              {m.kind === 'in' ? `at ${m.oldName}.` : 'here.'}
            </div>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <input type="checkbox" checked={m.keep} disabled={saving} onChange={ev => setPendingMove({ ...m, keep: ev.target.checked })} />
              {m.kind === 'in' ? `Keep roles at ${m.oldName} (still working there)` : 'Keep roles here (still working in this nucleus)'}
            </label>
          </>
        )}
        {hm && <HouseholdMoveNote move={hm} name={e.name} />}
        <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
          <button type="button" disabled={saving} onClick={() => finish(e, m)} style={btn('#3182ce', 'white')}>{saving ? 'Moving…' : hm ? `Move all ${hm.total} people` : 'Move'}</button>
          <button type="button" disabled={saving} onClick={() => setPendingMove(null)} style={btn('white', '#4a5568', '#cbd5e0')}>Cancel</button>
        </div>
      </div>
  );
}

// The open person's Resident and role ticks, with Save and Cancel (or the move to confirm).
export function PersonEditor({
  e, isHome, permissions, roles, residentEnabled, resident, setResident, ticked, setTicked,
  pendingMove, setPendingMove, srpAt, saving, saveError, close, save, finish,
}: {
  e: Editing; isHome: boolean; permissions: PermissionSet;
  // The roles offered for this person, and whether Resident can be changed.
  roles: string[]; residentEnabled: boolean;
  resident: boolean; setResident: (on: boolean) => void;
  ticked: string[]; setTicked: (update: (ticked: string[]) => string[]) => void;
  pendingMove: PendingMove | null; setPendingMove: (move: PendingMove | null) => void;
  srpAt: string | null; saving: boolean; saveError: string;
  close: () => void;
  save: (target: Editing) => void;
  finish: (target: Editing, move: PendingMove | null) => void;
}) {
  return (
      <div style={{ padding: '8px 0 4px', display: 'flex', flexDirection: 'column', gap: 6 }}>
        {isHome && (
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, color: residentEnabled ? undefined : '#a0aec0' }}>
            <input type="checkbox" checked={resident} disabled={!residentEnabled || saving || Boolean(pendingMove)}
              onChange={ev => setResident(ev.target.checked)} />
            {RESIDENT.icon} {RESIDENT.label}
          </label>
        )}
        {roles.map(role => {
          const { label, icon } = roleLabel(role);
          const editable = canEditRole(permissions, role);
          return (
            <label key={role} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, color: editable ? undefined : '#a0aec0' }}>
              <input
                type="checkbox"
                checked={ticked.includes(role)}
                disabled={!editable || saving || Boolean(pendingMove)}
                onChange={ev => setTicked(t => ev.target.checked ? [...t, role] : t.filter(r => r !== role))}
              />
              {icon} {label}
            </label>
          );
        })}
        {saveError && <div style={{ fontSize: 12, color: '#c53030' }}>{saveError}</div>}
        {pendingMove?.personId === e.id ? confirmMove({ e, m: pendingMove, srpAt, saving, setPendingMove, finish }) : (
          <div style={{ display: 'flex', gap: 8, marginTop: 4, justifyContent: 'flex-end' }}>
            <button type="button" disabled={saving} onClick={close} style={btn('white', '#4a5568', '#cbd5e0')}>Cancel</button>
            <button type="button" disabled={saving} onClick={() => save(e)} style={{ ...btn('#3182ce', 'white'), fontWeight: 600 }}>{saving ? 'Saving…' : 'Save'}</button>
          </div>
        )}
      </div>
  );
}
