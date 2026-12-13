'use client';

import { useState } from 'react';
import { readJson, sendJson } from '@/lib/apiClient';
import Modal from '../Modal';
import { btn } from './shared';

// The owner's try-out (2026-12-13): right after Add person's Save, "How do you know Ben?" as a small popup, beside the
// box at the end of the form (kept). One component and one caller (AddPerson), so either can be taken out again.
// Save adds it as any note is added (addPersonNote); Skip, Escape and a tap outside go on. onDone runs once, however
// it closes; the person is already saved, so it never makes them again.

// Asked only when the form's own box was left empty, and only when the new person may have notes.
export function askHowKnown(noteGiven: boolean, canAddNote: boolean | undefined): boolean {
  return !noteGiven && canAddNote !== false;
}

// A function that runs only the first time it's called.
export function once(fn: () => void): () => void {
  let done = false;
  return () => { if (!done) { done = true; fn(); } };
}

export function HowKnown({ firstName, individualId, onDone }: { firstName: string; individualId: string; onDone: () => void }) {
  const [text, setText] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  async function save() {
    if (!text.trim()) { onDone(); return; }
    setSaving(true); setError('');
    try {
      // One note, "Added: <text>" (owner, 2026-12-13): it fills in the "Added." note; if it can't, it's an ordinary note.
      await readJson(await sendJson('/api/person-notes', 'POST', { individualId, text, fillAddedNote: true }), "Couldn't save the note.");
      onDone();
    } catch (e: unknown) {
      // The text stays; Skip still goes on.
      setError(e instanceof Error ? e.message : "Couldn't save the note.");
      setSaving(false);
    }
  }
  return (
    // With text typed, Escape and a tap outside ask first (Modal's dirty); either way the caller goes on once it closes.
    <Modal portal onEscape={onDone} onBackdropClick={onDone} dirty={Boolean(text.trim())} role="dialog" aria-modal="true" aria-labelledby="how-know-title"
      style={{ background: 'white', borderRadius: 10, width: '100%', maxWidth: 420, padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div id="how-know-title" style={{ fontWeight: 700, fontSize: 17 }}>How do you know {firstName}?</div>
      <textarea autoFocus aria-labelledby="how-know-title" value={text} maxLength={2000} rows={3} disabled={saving} onChange={e => setText(e.target.value)}
        style={{ fontSize: 16, padding: '8px 10px', borderRadius: 6, border: '1px solid #cbd5e0', width: '100%', boxSizing: 'border-box', resize: 'vertical' }} />
      {error && <div role="alert" style={{ fontSize: 13, color: '#c53030' }}>{error}</div>}
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
        <button type="button" disabled={saving} onClick={onDone} style={btn('white', '#4a5568', '#cbd5e0')}>Skip</button>
        <button type="button" disabled={saving} onClick={() => void save()} style={{ ...btn('#3182ce', 'white'), fontWeight: 600 }}>{saving ? 'Saving…' : 'Save'}</button>
      </div>
    </Modal>
  );
}
