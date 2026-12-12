'use client';

import { useEffect, useRef, useState } from 'react';

// "Done, with something to read" (coordinator 2026-12-12, #392 and #394): an action in a dialog that finished, maybe
// with a note (a login the sign-in service kept; moved, but a role change didn't save). With no note the dialog closes
// and the screen hears of the change at once. With one, the note stays until closed, and the change is reported only
// then, however it's closed (its Close, Escape or a tap outside), since the People card closes its panel, and the dialog
// with it, on a change. Nothing can be done again meanwhile: the dialog shows only the note.
export function useDoneReport<T>(report: (change: T) => void, close: () => void) {
  const [note, setNote] = useState<string | null>(null);
  const pending = useRef<{ change: T } | null>(null);
  const latest = useRef(report);
  useEffect(() => { latest.current = report; });
  useEffect(() => () => { if (pending.current) latest.current(pending.current.change); }, []);
  const done = (change: T, message?: string | null) => {
    if (message) { pending.current = { change }; setNote(message); }
    else { close(); report(change); }
  };
  return { note, done };
}

export function DoneNote({ text, onClose }: { text: string; onClose: () => void }) {
  return (
    <div role="status" style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: 12, borderRadius: 8, background: 'white', fontSize: 14, color: '#2d3748' }}>
      <div>{text}</div>
      <button type="button" onClick={onClose}
        style={{ alignSelf: 'flex-end', minHeight: 44, padding: '8px 14px', borderRadius: 6, border: '1px solid #cbd5e0', background: 'white', color: '#4a5568', cursor: 'pointer' }}>Close</button>
    </div>
  );
}
