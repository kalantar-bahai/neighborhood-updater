'use client';

import { useEffect, useState } from 'react';
import type { PersonNote } from '@/lib/clusterNotebook';
import { apiFetch, readJson, sendJson } from '@/lib/apiClient';
import { noteHeading, noteIsGrey } from '@/lib/personNotes';
import { localToday } from '../PersonPanel';
import { btn } from '@kalantar-bahai/activity-ui';

// Notes on people (Q194, owner: yes, 2026-12-12). One NOTES line under ACTIVITIES in the shared PersonView, so the same on
// the nucleus page, the Home popup and Admin Roles. It owns its state (callers key it by the person): closed at first;
// opened, the newest 10 and "See more". "+" (where the server allows) opens a box right here: type, Save. Notes aren't
// edited; Delete where the server says so for that note. Text is shown as plain text with its line breaks, never HTML.
// nucleus: the page's nucleus, read as the details are (null from Home and Admin).
const MAX = 2000;

export function NotesList({ notes, more, today, busy, onMore, onDelete }: {
  notes: PersonNote[]; more: boolean; today: string; busy: boolean; onMore: () => void; onDelete: (n: PersonNote) => void;
}) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {notes.map(n => (
        // The app's own notes (created, moved, roles, hides, archives, merges) in grey.
        <div key={n.id} data-by-app={n.byApp} data-grey={noteIsGrey(n)} style={{ fontSize: 14, color: noteIsGrey(n) ? '#718096' : '#2d3748' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: '#718096' }}>
            <span>{noteHeading(n, today)}</span>
            {n.canDelete && (
              // Quiet (coordinator after #408): a small grey icon, the same confirmation.
              <button type="button" disabled={busy} onClick={() => onDelete(n)} aria-label="Delete note" title="Delete note"
                style={{ marginLeft: 'auto', background: 'none', border: 'none', color: '#a0aec0', cursor: 'pointer', minWidth: 32, minHeight: 32, padding: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M3 6h18" /><path d="M8 6V4h8v2" /><path d="M19 6l-1 14H6L5 6" />
                </svg>
              </button>
            )}
          </div>
          <div style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{n.text}</div>
        </div>
      ))}
      {more && (
        <button type="button" disabled={busy} onClick={onMore}
          style={{ alignSelf: 'flex-start', background: 'none', border: 'none', color: '#3182ce', fontSize: 13, cursor: 'pointer', minHeight: 32, padding: 0 }}>See more</button>
      )}
    </div>
  );
}

export function NotesSection({ individualId, nucleus, count, canAdd, onDirty }: {
  individualId: string; nucleus: string | null; count: number; canAdd: boolean;
  // Text typed in the box and not saved: the screen asks before closing (as a form with changes does).
  onDirty?: (dirty: boolean) => void;
}) {
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState<{ notes: PersonNote[]; more: boolean } | null>(null);
  const [shown, setShown] = useState(count);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [draft, setDraft] = useState<string | null>(null);
  const typing = (text: string | null) => { setDraft(text); onDirty?.(Boolean(text?.trim())); };
  const fetchPage = async (before: string | null) => {
    const q = new URLSearchParams({ individualId, ...(nucleus ? { nucleus } : {}), ...(before ? { before } : {}) });
    return await readJson(await apiFetch(`/api/person-notes?${q}`), "Couldn't read the notes.") as { notes: PersonNote[]; more: boolean };
  };

  // The count follows the details when they're read again (a move, a hide or a role change may add the app's own
  // note): an open list is read again, a closed one on its next opening. A draft being typed stays (review of #408).
  const [seen, setSeen] = useState(count);
  const [reread, setReread] = useState(0);
  if (count !== seen) {
    setSeen(count);
    setShown(count);
    if (open) setReread(n => n + 1); else setPage(null);
  }
  useEffect(() => {
    if (reread === 0) return;
    let live = true;
    fetchPage(null).then(p => { if (live) setPage(p); }, () => {});
    return () => { live = false; };
    // fetchPage reads only the person and the page's nucleus, which key this section.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reread]);

  async function load(before: string | null) {
    setBusy(true); setError('');
    try {
      const next = await fetchPage(before);
      setPage(p => (before && p ? { notes: [...p.notes, ...next.notes], more: next.more } : next));
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Couldn't read the notes.");
    } finally {
      setBusy(false);
    }
  }
  function toggle() {
    if (!open && !page) void load(null);
    setOpen(o => !o);
  }
  function cancel() {
    if (draft?.trim() && !window.confirm('Discard your changes?')) return;
    typing(null);
  }
  async function save() {
    if (!draft?.trim()) return;
    setBusy(true); setError('');
    try {
      const { note } = await readJson(await sendJson('/api/person-notes', 'POST', { individualId, text: draft }), "Couldn't save the note.") as { note: PersonNote };
      typing(null);
      setShown(n => n + 1);
      setOpen(true);
      if (page) {
        setPage({ ...page, notes: [note, ...page.notes] });
      } else {
        // Added to a list not read yet: read the newest 10 (the new one first), not the new one alone (review of #408).
        setBusy(false);
        await load(null);
        return;
      }
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Couldn't save the note.");
    } finally {
      setBusy(false);
    }
  }
  async function remove(n: PersonNote) {
    if (!window.confirm('Delete this note?')) return;
    setBusy(true); setError('');
    try {
      await readJson(await sendJson('/api/person-notes', 'DELETE', { noteId: n.id }), "Couldn't delete the note.");
      setShown(c => Math.max(0, c - 1));
      setPage(p => p && { ...p, notes: p.notes.filter(x => x.id !== n.id) });
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Couldn't delete the note.");
    } finally {
      setBusy(false);
    }
  }

  if (shown === 0 && !canAdd) return null;
  return (
    <div className="pd-section">
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        {/* The whole line the twisty, as ACTIVITIES: "▶ NOTES (14)". With none, the word alone. */}
        <button type="button" className="pd-section-label" onClick={toggle} aria-expanded={open} disabled={shown === 0 && !page}
          style={{ display: 'flex', gap: 6, alignItems: 'center', background: 'none', border: 'none', padding: 0, cursor: shown === 0 && !page ? 'default' : 'pointer', textAlign: 'left', minHeight: 32 }}>
          {shown > 0 && <span aria-hidden>{open ? '▼' : '▶'}</span>}Notes
          {shown > 0 && <span style={{ textTransform: 'none', fontWeight: 400, letterSpacing: 0 }}>{`(${shown})`}</span>}
        </button>
        {canAdd && draft === null && (
          <button type="button" aria-label="Add a note" title="Add a note" onClick={() => typing('')}
            style={{ marginLeft: 'auto', width: 44, height: 32, borderRadius: 6, border: '1px solid #bee3f8', background: 'white', color: '#2b6cb0', fontSize: 18, cursor: 'pointer' }}>+</button>
        )}
      </div>
      {draft !== null && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <textarea autoFocus aria-label="Note" value={draft} maxLength={MAX} rows={3} disabled={busy} onChange={e => typing(e.target.value)}
            onKeyDown={e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cancel(); } }}
            style={{ fontSize: 16, padding: '8px 10px', borderRadius: 6, border: '1px solid #cbd5e0', width: '100%', boxSizing: 'border-box', resize: 'vertical' }} />
          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
            <button type="button" disabled={busy} onClick={cancel} style={btn('white', '#4a5568', '#cbd5e0')}>Cancel</button>
            <button type="button" disabled={busy || !draft.trim()} onClick={() => void save()}
              style={{ ...btn('#3182ce', 'white'), fontWeight: 600, opacity: busy || !draft.trim() ? 0.6 : 1 }}>{busy ? 'Saving…' : 'Save'}</button>
          </div>
        </div>
      )}
      {error && <div role="alert" style={{ fontSize: 13, color: '#c53030' }}>{error}</div>}
      {open && page && <NotesList notes={page.notes} more={page.more} today={localToday()} busy={busy} onMore={() => void load(page.notes.at(-1)?.id ?? null)} onDelete={n => void remove(n)} />}
    </div>
  );
}
