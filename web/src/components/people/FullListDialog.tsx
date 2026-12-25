import { activityLines } from '@/lib/people';
import type { Participation } from '@/lib/clusterNotebook';
import { Modal } from '@kalantar-bahai/activity-ui';

// Every activity, one line each, in a dialog over the page (portal: cards clip with overflow hidden).
// Used on the People card and in the person popup (#367).
export function FullListDialog({ name, participation, close }: { name: string; participation: Participation[]; close: () => void }) {
  const lines = activityLines(participation);
  return (
    <Modal light portal onBackdropClick={close} onEscape={close}
      role="dialog" aria-modal="true" aria-label={`${name}: activities`}
      style={{ background: 'white', borderRadius: 8, width: '100%', maxWidth: 480, maxHeight: '80vh', display: 'flex', flexDirection: 'column' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 14px', borderBottom: '1px solid #e2e8f0' }}>
        <div style={{ fontSize: 14, fontWeight: 600 }}>{name}: activities</div>
        <button type="button" autoFocus onClick={close}
          style={{ background: 'none', border: 'none', fontSize: 13, color: '#2b6cb0', cursor: 'pointer' }}>Close</button>
      </div>
      <div style={{ overflowY: 'auto', padding: '8px 14px 12px', display: 'flex', flexDirection: 'column', gap: 6 }}>
        {lines.map(l => (
          <div key={l.key} style={{ display: 'flex', gap: 6, fontSize: 13 }}>
            <span aria-hidden="true">{l.icon}</span>
            <div>
              <div>{l.title}</div>
              {l.detail && <div style={{ fontSize: 12, color: '#718096' }}>{l.detail}</div>}
            </div>
          </div>
        ))}
      </div>
    </Modal>
  );
}
