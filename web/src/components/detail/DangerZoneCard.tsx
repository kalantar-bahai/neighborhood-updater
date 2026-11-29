import type { NucleusDetail, NucleusRow } from '@/types';
import { deleteNotice } from '@/lib/srp';
import type { SetOpen } from './shared';

export default function DangerZoneCard({ dangerOpen, setDangerOpen, srpState, childCount, row, deleteInput, onDeleteInput, deleting, deleteNucleus, deleteError }: {
  dangerOpen: boolean;
  setDangerOpen: SetOpen;
  srpState: NucleusDetail['srp']['state'];
  childCount: number;
  row: NucleusRow;
  deleteInput: string;
  onDeleteInput: (typed: string) => void;
  deleting: boolean;
  deleteNucleus: () => void;
  deleteError: string | null;
}) {
  return (
    <div className="card" style={{ borderColor: '#fed7d7' }}>
      <div
        className="card-header"
        onClick={() => setDangerOpen(o => !o)}
        style={{ cursor: 'pointer', userSelect: 'none', background: '#fff5f5', borderBottomColor: '#fed7d7', color: '#c53030' }}
      >
        <span><span style={{ fontSize: 11, marginRight: 6 }}>{dangerOpen ? '▼' : '▶'}</span>Danger Zone</span>
      </div>
      {dangerOpen && (
        <div className="card-body">
          <p style={{ fontSize: 13, color: '#744210', background: '#fffbeb', border: '1px solid #f6e05e', borderRadius: 6, padding: '8px 12px', margin: 0 }}>
            {deleteNotice(srpState === 'IN_SRP', childCount > 0)}
          </p>
          <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end', marginTop: 4 }}>
            <div className="field" style={{ flex: 1, margin: 0 }}>
              <label style={{ fontSize: 10, fontWeight: 700, color: '#c53030', textTransform: 'uppercase', letterSpacing: '0.4px' }}>
                Type &ldquo;{row.nucleus}&rdquo; to confirm
              </label>
              <input
                type="text"
                value={deleteInput}
                onChange={e => onDeleteInput(e.target.value)}
                placeholder={row.nucleus}
                style={{ fontSize: 13 }}
              />
            </div>
            <button
              disabled={deleting || deleteInput !== row.nucleus}
              onClick={deleteNucleus}
              style={{
                fontSize: 13, fontWeight: 600, padding: '7px 16px', borderRadius: 6, border: 'none',
                background: deleteInput === row.nucleus ? '#c53030' : '#a0aec0',
                color: 'white', cursor: deleteInput === row.nucleus ? 'pointer' : 'default',
                whiteSpace: 'nowrap', alignSelf: 'flex-end', marginBottom: 1,
              }}
            >
              {deleting ? 'Deleting…' : 'Delete nucleus'}
            </button>
          </div>
          {deleteError && <div style={{ fontSize: 13, color: '#c53030', marginTop: 4 }}>{deleteError}</div>}
        </div>
      )}
    </div>
  );
}
