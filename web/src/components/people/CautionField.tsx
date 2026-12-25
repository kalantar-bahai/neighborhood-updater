import { useState } from 'react';
import type { Caution } from '@/lib/clusterNotebook';
import { CAUTION_REASON_MAX, CAUTION_WARNING_MAX, validateCaution } from '@/lib/caution';
import { saveCaution } from './api';
import { btn } from '@kalantar-bahai/activity-ui';

// A person's caution at the top of Edit details (stage 5): the warning in red for anyone who sees the person, the
// reason only when the server sends it (Administrator/CSO). Setting, changing or removing it has its own small form and
// Save, apart from the main one; only those the server allows (canEdit, canEditCaution) see the buttons.

const INPUT: React.CSSProperties = { fontSize: 16, padding: '8px 10px', borderRadius: 6, border: '1px solid #cbd5e0', width: '100%', boxSizing: 'border-box' };
const LABEL: React.CSSProperties = { fontSize: 13, fontWeight: 600, color: '#2d3748' };
const ERROR: React.CSSProperties = { fontSize: 13, color: '#c53030' };

// readOnly (Inspect, Q191): the caution as it stands, with nothing to add, edit or remove.
export function CautionField({ nucleus, individualId, caution, canAdd, disabled, readOnly = false, onChanged }: {
  // null: opened from Home's search (#220).
  nucleus: string | null; individualId: string; caution: Caution | null;
  // May set a caution where there is none.
  canAdd: boolean;
  disabled: boolean; readOnly?: boolean;
  onChanged: (next: Caution | null) => void;
}) {
  const [draft, setDraft] = useState<{ warning: string; reason: string } | null>(null);
  const [errors, setErrors] = useState<{ warning?: string; reason?: string }>({});
  const [failure, setFailure] = useState('');
  const [busy, setBusy] = useState(false);
  const off = disabled || busy;

  async function send(set: { warning: string; reason: string } | null) {
    setBusy(true);
    setFailure('');
    try {
      onChanged(await saveCaution(nucleus, individualId, set));
      setDraft(null);
    } catch (e: unknown) {
      setFailure(e instanceof Error ? e.message : "Couldn't save the caution");
    } finally {
      setBusy(false);
    }
  }

  function save() {
    if (!draft) return;
    const found = validateCaution(draft.warning, draft.reason);
    setErrors(found);
    if (found.warning || found.reason) return;
    void send(draft);
  }

  if (draft) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, padding: 10, border: '1px solid #feb2b2', borderRadius: 6, background: '#fff5f5' }}>
        <label htmlFor="person-caution-warning" style={LABEL}>Caution</label>
        <input id="person-caution-warning" value={draft.warning} maxLength={CAUTION_WARNING_MAX} disabled={off} autoComplete="off" style={INPUT} autoFocus
          aria-invalid={Boolean(errors.warning)} onChange={ev => { setDraft({ ...draft, warning: ev.target.value }); setErrors(x => ({ ...x, warning: undefined })); }} />
        {errors.warning && <div style={ERROR}>{errors.warning}</div>}
        <label htmlFor="person-caution-reason" style={LABEL}>Reason</label>
        <textarea id="person-caution-reason" value={draft.reason} maxLength={CAUTION_REASON_MAX} disabled={off} rows={3} style={{ ...INPUT, resize: 'vertical' }}
          aria-invalid={Boolean(errors.reason)} onChange={ev => { setDraft({ ...draft, reason: ev.target.value }); setErrors(x => ({ ...x, reason: undefined })); }} />
        {errors.reason && <div style={ERROR}>{errors.reason}</div>}
        {failure && <div role="alert" style={ERROR}>{failure}</div>}
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <button type="button" disabled={off} onClick={() => { setDraft(null); setErrors({}); setFailure(''); }} style={btn('white', '#4a5568', '#cbd5e0')}>Cancel</button>
          <button type="button" disabled={off} onClick={save} style={btn('#c53030', 'white')}>{busy ? 'Saving…' : 'Save caution'}</button>
        </div>
      </div>
    );
  }

  if (!caution) {
    if (!canAdd || readOnly) return null;
    return (
      <button type="button" disabled={off} onClick={() => setDraft({ warning: '', reason: '' })}
        style={{ ...btn('white', '#c53030', '#feb2b2'), alignSelf: 'flex-start' }}>+ Add caution</button>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, padding: 10, border: '1px solid #feb2b2', borderRadius: 6, background: '#fff5f5' }}>
      <div style={{ fontSize: 15, fontWeight: 600, color: '#c53030', overflowWrap: 'anywhere' }}><span aria-hidden="true">⚠ </span>{caution.warning}</div>
      {caution.reason && <div style={{ fontSize: 14, color: '#4a5568', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{caution.reason}</div>}
      {failure && <div role="alert" style={ERROR}>{failure}</div>}
      {caution.canEdit && !readOnly && (
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" disabled={off} onClick={() => setDraft({ warning: caution.warning, reason: caution.reason ?? '' })}
            style={btn('white', '#c53030', '#feb2b2')}>Edit caution</button>
          <button type="button" disabled={off} onClick={() => { if (window.confirm('Remove the caution?')) void send(null); }}
            style={btn('white', '#4a5568', '#cbd5e0')}>Remove caution</button>
        </div>
      )}
    </div>
  );
}
