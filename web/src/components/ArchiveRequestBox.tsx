import { useState } from 'react';
import type { PersonArchive } from '@/lib/clusterNotebook';
import { alreadyDoneText, archiveStatusText, archiveStepText, currentStep, stopReason } from '@/lib/archiveInSrp';
import { revealOnOpen } from '@/lib/reveal';

// An archive or unarchive of someone in SRP that is under way or stopped (#362): its steps, the server's note under the
// step it waits on, and after a stop why, what already happened here, and Try again (which files the request again:
// steps already done are skipped). Used at the top of Edit details and on the admin Hidden people rows.
export default function ArchiveRequestBox({ archive: a, stopped, disabled, onRetry }: {
  archive: PersonArchive; stopped: boolean; disabled: boolean;
  // Files the request again; resolves to an error to show, or null.
  onRetry: () => Promise<string | null>;
}) {
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');
  const current = currentStep(a);
  const done = stopped ? alreadyDoneText(a) : null;
  async function retry() {
    setBusy(true); setFailure('');
    setFailure((await onRetry()) ?? '');
    setBusy(false);
  }
  return (
    <div ref={revealOnOpen} role="status" style={{
      display: 'flex', flexDirection: 'column', gap: 6, padding: 10, borderRadius: 6, fontSize: 14, boxSizing: 'border-box',
      ...(stopped ? { border: '1px solid #f6e05e', background: '#fffff0' } : { border: '1px solid #bee3f8', background: '#ebf8ff' }),
    }}>
      <div style={{ fontWeight: 600 }}>{archiveStatusText(a)}</div>
      {stopped && <div>{stopReason(a)}</div>}
      <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 4 }}>
        {a.steps.map((st, i) => (
          <li key={st.kind}>
            <span aria-hidden style={{ display: 'inline-block', width: 20 }}>{st.done ? '✓' : st.error ? '✗' : '○'}</span>
            {archiveStepText(a, st.kind)}
            {i === current && a.message?.trim() && <div style={{ marginLeft: 20, fontSize: 13, color: '#4a5568' }}>{a.message.trim()}</div>}
          </li>
        ))}
      </ol>
      {done && <div style={{ fontSize: 13, color: '#4a5568' }}>{done}</div>}
      {stopped && (
        <button type="button" disabled={disabled || busy} onClick={() => void retry()}
          style={{ alignSelf: 'flex-start', minHeight: 44, padding: '8px 14px', borderRadius: 6, border: 'none', background: '#3182ce', color: 'white', fontSize: 14, cursor: 'pointer', opacity: disabled || busy ? 0.6 : 1 }}>
          {busy ? 'Trying again…' : 'Try again'}
        </button>
      )}
      {failure && <div role="alert" style={{ fontSize: 13, color: '#c53030' }}>{failure}</div>}
    </div>
  );
}
