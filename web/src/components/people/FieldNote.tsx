import type { FieldNote } from '@/lib/personEdit';

// The line under a field in Edit details, or under a locality's contact (#524): its error, else its sending state. A pending state is the ⏳ moves use (owner, Q35).
export function Note({ id, error, note }: { id: string; error?: string; note: FieldNote | null }) {
  if (error) return <div id={id} style={{ fontSize: 13, color: '#c53030' }}>{error}</div>;
  if (!note) return <div id={id} hidden />;
  if (note.tone === 'wait') return <div id={id}><span role="img" aria-label={note.text} title={note.text}>⏳</span></div>;
  if (note.tone === 'plain') return <div id={id} className="field-note">{note.text}</div>;
  return <div id={id} style={{ fontSize: 13, color: '#c53030' }}>{note.text}</div>;
}
