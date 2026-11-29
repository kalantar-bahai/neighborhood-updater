import { createPortal } from 'react-dom';
import { activityLines, type PersonRow } from '@/lib/people';

// Every activity, one line each, in a dialog over the page (portal: cards clip with overflow hidden).
export function FullListDialog({ row, close }: { row: PersonRow; close: () => void }) {
  const lines = activityLines(row.participation);
  return createPortal(
    <div onClick={close}
      style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.3)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 16 }}>
      <div role="dialog" aria-modal="true" aria-label={`${row.name}: activities`} onClick={ev => ev.stopPropagation()}
        style={{ background: 'white', borderRadius: 8, width: '100%', maxWidth: 480, maxHeight: '80vh', display: 'flex', flexDirection: 'column' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 14px', borderBottom: '1px solid #e2e8f0' }}>
          <div style={{ fontSize: 14, fontWeight: 600 }}>{row.name}: activities</div>
          <button type="button" onClick={close}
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
      </div>
    </div>,
    document.body,
  );
}
