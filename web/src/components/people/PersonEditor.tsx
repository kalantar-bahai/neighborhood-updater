import type { PermissionSet } from '@/lib/clusterNotebook';
import { householdMove } from '@/lib/households';
import { revealOnOpen } from '@/lib/reveal';
import { RESIDENT, canEditRole, srpAtNote } from '@/lib/people';
import { HouseholdMoveNote } from '../HouseholdMoveNote';
import { type Editing, type PendingMove } from './shared';
import { roleLabel, KeepRoles, btn } from '@kalantar-bahai/activity-ui';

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
        <KeepRoles name={e.name} roles={m.oldRoles} at={m.kind === 'in' ? m.oldName : null} keep={m.keep} disabled={saving}
          onKeep={keep => setPendingMove({ ...m, keep })} />
        {hm && <HouseholdMoveNote move={hm} name={e.name} />}
        <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
          <button type="button" disabled={saving} onClick={() => finish(e, m)} style={btn('#3182ce', 'white')}>{saving ? 'Moving…' : hm ? `Move all ${hm.total} people` : 'Move'}</button>
          <button type="button" disabled={saving} onClick={() => setPendingMove(null)} style={btn('white', '#4a5568', '#cbd5e0')}>Cancel</button>
        </div>
      </div>
  );
}

// + Add's one button (#664, owner Q312 A): what it does, or that it is doing it.
export function addButtonLabel({ move, total, saving }: { move: boolean; total: number | null; saving: boolean }): string {
  if (saving) return move ? 'Moving…' : 'Saving…';
  if (!move) return 'Add';
  return total ? `Move all ${total} people` : 'Move here';
}

// + Add's move, shown under the ticks and the button while Resident asks for it: where they live now, SRP's note, their
// roles there, and who moves with them. The one button above does it.
function moveLines({ e, m, srpAt, saving, setPendingMove }: {
  e: Editing; m: PendingMove; srpAt: string | null; saving: boolean; setPendingMove: (move: PendingMove | null) => void;
}) {
  const hm = householdMove(e.household, e.id);
  return (
      <div style={{ border: '1px solid #bee3f8', background: '#ebf8ff', borderRadius: 6, padding: 8, fontSize: 13, display: 'flex', flexDirection: 'column', gap: 4 }}>
        <div>Lives in: {e.placePath || 'not recorded'}</div>
        {srpAtNote(srpAt) && <div>{srpAtNote(srpAt)}</div>}
        <KeepRoles name={e.name} roles={m.oldRoles} at={m.oldName} keep={m.keep} disabled={saving}
          onKeep={keep => setPendingMove({ ...m, keep })} />
        {hm && <HouseholdMoveNote move={hm} name={e.name} />}
      </div>
  );
}

// The open person's Resident and role ticks, with Save and Cancel (or the move to confirm).
// adding (the + Add panel, #664): the move shows with the ticks, and one button (add) does it all.
export function PersonEditor({
  e, isHome, permissions, roles, residentEnabled, resident, setResident, ticked, setTicked,
  pendingMove, setPendingMove, srpAt, saving, saveError, close, save, finish, adding = false, add,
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
  adding?: boolean; add?: (target: Editing) => void;
}) {
  const move = pendingMove?.personId === e.id ? pendingMove : null;
  // Adding, the ticks stay open while the move shows; elsewhere they wait on the Move step.
  const held = saving || (!adding && Boolean(pendingMove));
  return (
      <div style={{ padding: '8px 0 4px', display: 'flex', flexDirection: 'column', gap: 6 }}>
        {isHome && (
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, color: residentEnabled ? undefined : '#a0aec0' }}>
            <input type="checkbox" checked={resident} disabled={!residentEnabled || held}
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
                disabled={!editable || held}
                onChange={ev => setTicked(t => ev.target.checked ? [...t, role] : t.filter(r => r !== role))}
              />
              {icon} {label}
            </label>
          );
        })}
        {saveError && <div style={{ fontSize: 12, color: '#c53030' }}>{saveError}</div>}
        {adding ? (<>
          <div style={{ display: 'flex', gap: 8, marginTop: 4, justifyContent: 'flex-end' }}>
            {/* 44px high: the tap that must not miss (#664). */}
            <button type="button" disabled={saving} onClick={close} style={{ ...btn('white', '#4a5568', '#cbd5e0'), minHeight: 44 }}>Cancel</button>
            <button type="button" disabled={saving} onClick={() => add?.(e)} style={{ ...btn('#3182ce', 'white'), minHeight: 44, fontWeight: 600 }}>
              {addButtonLabel({ move: Boolean(move), total: move ? householdMove(e.household, e.id)?.total ?? null : null, saving })}
            </button>
          </div>
          {/* Under the button: their roles where they live now arrive a moment after the pick, and must not push it down. */}
          {move && moveLines({ e, m: move, srpAt, saving, setPendingMove })}
        </>) : move ? confirmMove({ e, m: move, srpAt, saving, setPendingMove, finish }) : (
          <div style={{ display: 'flex', gap: 8, marginTop: 4, justifyContent: 'flex-end' }}>
            <button type="button" disabled={saving} onClick={close} style={btn('white', '#4a5568', '#cbd5e0')}>Cancel</button>
            <button type="button" disabled={saving} onClick={() => save(e)} style={{ ...btn('#3182ce', 'white'), fontWeight: 600 }}>{saving ? 'Saving…' : 'Save'}</button>
          </div>
        )}
      </div>
  );
}
