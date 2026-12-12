'use client';

import { useEffect, useState } from 'react';
import { deletePersonConfirm } from '@/lib/admin';
import { moveChoices } from '@/lib/personActions';
import type { PersonRow } from '@/lib/people';
import { readJson, sendJson } from '@/lib/apiClient';
import { postHide } from './people/api';
import { btn } from './people/shared';

// The person menu's confirms (Q191), as few words as before: Hide from a nucleus (with an optional reason) and Delete.
// Archive's is ArchiveDialog. Each asks first, as these always have.
const BOX: React.CSSProperties = { display: 'flex', flexDirection: 'column', gap: 8, padding: 12, borderRadius: 8, fontSize: 14 };
const ERROR: React.CSSProperties = { fontSize: 13, color: '#c53030' };

// rolesLine: "Ana is Contact here; hiding keeps the role." where their roles at that nucleus are known.
export function HideDialog({ name, individualId, nucleus, rolesLine = null, onDone, onClose }: {
  name: string; individualId: string; nucleus: string; rolesLine?: string | null; onDone: (person: PersonRow) => void; onClose: () => void;
}) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');
  async function hide() {
    setBusy(true); setFailure('');
    try {
      onDone(await postHide(nucleus, individualId, true, reason.trim() || undefined)); onClose();
    } catch (e: unknown) {
      setFailure(e instanceof Error ? e.message : "Couldn't hide");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div style={{ ...BOX, border: '1px solid #e2e8f0', background: '#f7fafc' }}>
      <div style={{ fontWeight: 600 }}>Hide {name} from {nucleus}?</div>
      <div>Stays in SRP; a CSO can review and archive.</div>
      {rolesLine && <div>{rolesLine}</div>}
      <label style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        Reason (optional)
        <input type="text" value={reason} disabled={busy} placeholder="e.g. moved away" onChange={ev => setReason(ev.target.value)}
          style={{ border: '1px solid #cbd5e0', borderRadius: 6, background: 'white', padding: '6px 8px', fontSize: 16, color: '#2d3748' }} />
      </label>
      {failure && <div role="alert" style={ERROR}>{failure}</div>}
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
        <button type="button" disabled={busy} onClick={onClose} style={btn('white', '#4a5568', '#cbd5e0')}>Cancel</button>
        <button type="button" disabled={busy} onClick={() => void hide()} style={btn('#c53030', 'white')}>{busy ? 'Hiding…' : 'Hide'}</button>
      </div>
    </div>
  );
}

export function DeleteDialog({ name, individualId, cluster, onDone, onClose }: {
  name: string; individualId: string; cluster: string; onDone: () => void; onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');
  const [question, detail] = deletePersonConfirm(name);
  async function remove() {
    setBusy(true); setFailure('');
    try {
      await readJson(await sendJson('/api/admin/not-in-srp', 'DELETE', { cluster, individualId }), "Couldn't delete this person");
      onClose(); onDone();
    } catch (e: unknown) {
      setFailure(e instanceof Error ? e.message : "Couldn't delete this person");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div style={{ ...BOX, border: '1px solid #feb2b2', background: '#fff5f5' }}>
      <div style={{ fontWeight: 600 }}>{question}</div>
      <div style={{ color: '#4a5568' }}>{detail}</div>
      {failure && <div role="alert" style={ERROR}>{failure}</div>}
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
        <button type="button" disabled={busy} onClick={onClose} style={btn('white', '#4a5568', '#cbd5e0')}>Cancel</button>
        <button type="button" disabled={busy} onClick={() => void remove()} style={btn('#c53030', 'white')}>{busy ? 'Deleting…' : 'Delete'}</button>
      </div>
    </div>
  );
}

// Move to another nucleus… / Add to a nucleus… (Q191): a Neighborhood in their cluster, and who moves too (the whole
// household moves together). As few words as the pictures.
export function MoveDialog({ title, individualId, cluster, current, alsoMoves, onDone, onClose }: {
  title: string; individualId: string; cluster: string; current: string | null; alsoMoves: string[];
  onDone: () => void; onClose: () => void;
}) {
  const [choices, setChoices] = useState<string[] | null>(null);
  const [to, setTo] = useState('');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');
  useEffect(() => {
    let live = true;
    fetch('/api/initial-data').then(r => r.json()).then(
      d => { if (live) setChoices(moveChoices(d.rows ?? [], cluster, current)); },
      () => { if (live) { setChoices([]); setFailure("Couldn't load the neighborhoods."); } },
    );
    return () => { live = false; };
  }, [cluster, current]);
  async function move() {
    setBusy(true); setFailure('');
    try {
      await readJson(await sendJson('/api/person-move', 'POST', { individualId, nucleus: to }), "Couldn't move them");
      onClose(); onDone();
    } catch (e: unknown) {
      setFailure(e instanceof Error ? e.message : "Couldn't move them");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div style={{ ...BOX, border: '1px solid #bee3f8', background: '#ebf8ff' }}>
      <div style={{ fontWeight: 600 }}>{title}</div>
      <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        Neighborhood
        <select value={to} disabled={busy || !choices} onChange={ev => setTo(ev.target.value)}
          style={{ border: '1px solid #cbd5e0', borderRadius: 6, background: 'white', padding: '8px', fontSize: 16, color: '#2d3748' }}>
          <option value="">{choices ? 'Choose…' : 'Loading…'}</option>
          {(choices ?? []).map(n => <option key={n} value={n}>{n}</option>)}
        </select>
      </label>
      {to && alsoMoves.length > 0 && <div>Also moves: {alsoMoves.join(', ')}</div>}
      {failure && <div role="alert" style={ERROR}>{failure}</div>}
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
        <button type="button" disabled={busy} onClick={onClose} style={btn('white', '#4a5568', '#cbd5e0')}>Cancel</button>
        <button type="button" disabled={busy || !to} onClick={() => void move()} style={btn('#3182ce', 'white')}>{busy ? 'Moving…' : 'Move'}</button>
      </div>
    </div>
  );
}
