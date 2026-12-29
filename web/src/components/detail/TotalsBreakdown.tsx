import { useState } from 'react';
import { totalsCaption, type breakdownRows } from '@/lib/parentScope';
import { Modal } from '@kalantar-bahai/activity-ui';

// Under the circle and the activities on a parent page in "including" (#189): one line saying what the totals
// cover, an ⓘ that opens the per-nucleus table, and, after a tap on a figure, how to change it.
// A nucleus's population that its whole locality's figure stands in for (#632): grey, in brackets, not in the total.
const MUTED = { color: '#a0aec0' };
const MUTED_TITLE = 'Counted in its locality';

export const CHANGE_PROMPT = 'Switch to "This neighbourhood only" to change it.';

// area (#550): an Area's page, which has no switch, so no prompt to use it.
export function TotalsCaption({ count, title, columns, rows, prompt, area = false }: {
  count: number; title: string; columns: string[]; rows: ReturnType<typeof breakdownRows>; prompt: boolean; area?: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <p style={{ fontSize: 12, color: '#718096', margin: '6px 0 0', display: 'flex', alignItems: 'center', gap: 6 }}>
        <span>{totalsCaption(count, area)}</span>
        <button type="button" onClick={() => setOpen(true)} aria-label={title}
          style={{ background: 'none', border: 'none', padding: 0, minWidth: 44, minHeight: 44, cursor: 'pointer', color: '#3182ce', fontSize: 16, lineHeight: 1 }}>ⓘ</button>
      </p>
      {prompt && !area && <p role="status" style={{ fontSize: 12, color: '#2c5282', margin: '4px 0 0' }}>{CHANGE_PROMPT}</p>}
      {open && (
        <Modal portal light onBackdropClick={() => setOpen(false)} onEscape={() => setOpen(false)} role="dialog" aria-modal="true" aria-label={title}
          style={{ background: 'white', borderRadius: 10, padding: 16, width: '100%', maxWidth: 640, maxHeight: '90vh', overflow: 'auto' }}>
          <div style={{ display: 'flex', alignItems: 'center', marginBottom: 10 }}>
            <div style={{ fontWeight: 700, flex: 1 }}>{title}</div>
            <button type="button" onClick={() => setOpen(false)} style={{ fontSize: 13, background: 'none', border: '1px solid #cbd5e0', borderRadius: 6, padding: '4px 10px', cursor: 'pointer' }}>Close</button>
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ borderCollapse: 'collapse', fontSize: 13, width: '100%' }}>
              <thead>
                <tr>
                  <th style={{ textAlign: 'left', padding: '4px 8px', borderBottom: '1px solid #e2e8f0' }}>Neighbourhood</th>
                  {columns.map(c => <th key={c} style={{ textAlign: 'right', padding: '4px 8px', borderBottom: '1px solid #e2e8f0', whiteSpace: 'nowrap' }}>{c}</th>)}
                </tr>
              </thead>
              <tbody>
                {rows.map(r => (
                  <tr key={r.name + (r.total ? ':total' : '')} style={r.total ? { fontWeight: 700, borderTop: '2px solid #e2e8f0' } : undefined}>
                    <td style={{ padding: '4px 8px', whiteSpace: 'nowrap' }}>{r.name}</td>
                    {r.cells.map((v, i) => <td key={i} style={{ textAlign: 'right', padding: '4px 8px', ...(r.muted[i] ? MUTED : {}) }} title={r.muted[i] ? MUTED_TITLE : undefined}>{r.muted[i] && v !== null ? `(${v})` : v ?? ''}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Modal>
      )}
    </>
  );
}
