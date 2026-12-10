import { hideNote, hideRolesLine, type PersonRow } from '@/lib/people';
import { revealOnOpen } from '@/lib/reveal';
import { btn, type Editing, type HideConfirm, type PendingMove } from './shared';

// Editors (canWrite) only: Hide… with its confirm, or for a hidden person who/when/why and Unhide.
export function HideSection({ e, row, canWrite, nucleus, saving, pendingMove, hideConfirm, setHideConfirm, hideError, setHideError, setHidden }: {
  e: Editing; row: PersonRow | undefined; canWrite: boolean; nucleus: string; saving: boolean;
  pendingMove: PendingMove | null;
  hideConfirm: HideConfirm | null; setHideConfirm: (confirm: HideConfirm | null) => void;
  hideError: string; setHideError: (error: string) => void;
  setHidden: (target: Editing, hidden: boolean, reason?: string) => void;
}) {
  if (!canWrite || !row) return null;
  const confirm = hideConfirm?.personId === e.id ? hideConfirm : null;
  const rolesLine = hideRolesLine(e.name, row.roles);
  return (
    <div className="pd-section">
      {row.hidden ? (
        <>
          {row.hide && <div style={{ fontSize: 13, color: '#4a5568' }}>{hideNote(row.hide)}</div>}
          <div>
            <button type="button" disabled={saving} onClick={() => setHidden(e, false)} style={btn('white', '#4a5568', '#cbd5e0')}>
              {saving ? 'Unhiding…' : 'Unhide'}
            </button>
          </div>
        </>
      ) : confirm ? (
        <div ref={revealOnOpen} style={{ border: '1px solid #e2e8f0', background: '#f7fafc', borderRadius: 6, padding: 8, fontSize: 13, display: 'flex', flexDirection: 'column', gap: 4 }}>
          <div style={{ fontWeight: 600 }}>Hide {e.name} from {nucleus}?</div>
          <div>Stays in SRP; a CSO can review and archive.</div>
          {rolesLine && <div>{rolesLine}</div>}
          <label style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            Reason (optional)
            {/* Explicit border and background: the page's CSS reset leaves a bare input invisible (owner, 2026-11-23). */}
            <input type="text" value={confirm.reason} disabled={saving} placeholder="e.g. moved away"
              onChange={ev => setHideConfirm({ personId: e.id, reason: ev.target.value })}
              style={{ border: '1px solid #cbd5e0', borderRadius: 6, background: 'white', padding: '6px 8px', fontSize: 16, color: '#2d3748' }} />
          </label>
          <div style={{ display: 'flex', gap: 8, marginTop: 4, justifyContent: 'flex-end' }}>
            <button type="button" disabled={saving} onClick={() => setHideConfirm(null)} style={btn('white', '#4a5568', '#cbd5e0')}>Cancel</button>
            <button type="button" disabled={saving} onClick={() => setHidden(e, true, confirm.reason)} style={btn('#c53030', 'white')}>
              {saving ? 'Hiding…' : 'Hide'}
            </button>
          </div>
        </div>
      ) : (
        <div>
          <button type="button" disabled={saving || Boolean(pendingMove)} onClick={() => { setHideError(''); setHideConfirm({ personId: e.id, reason: '' }); }}
            style={btn('white', '#4a5568', '#cbd5e0')}>Hide…</button>
        </div>
      )}
      {hideError && <div style={{ fontSize: 12, color: '#c53030' }}>{hideError}</div>}
    </div>
  );
}
