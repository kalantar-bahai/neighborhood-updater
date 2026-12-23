import { useState } from 'react';
import type { Included } from '@/lib/clusterNotebook';
import { includeChanges, includeWhere, pickerRows } from '@/lib/areaIncludes';
import { readJson, sendJson } from '@/lib/apiClient';
import Modal from '../Modal';
import { useVisibleArea } from '../useVisibleArea';
import { btn } from '../people/shared';

export type IncludesAnswer = { includes: { nuclei: Included[]; others: number }; candidates: Included[] };

// Change what an Area includes (#550): what it includes, ticked, and the nuclei this user may add (cluster-notebook
// decides which). Save sends what was added, then what was removed.
export default function IncludesPicker({ area, included, candidates, onSaved, onClose }: {
  area: string; included: Included[]; candidates: Included[];
  onSaved: (next: IncludesAnswer) => void; onClose: () => void;
}) {
  const visible = useVisibleArea();
  const before = included.map(i => i.id);
  const [ticked, setTicked] = useState(() => new Set(before));
  const [query, setQuery] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const changes = includeChanges(before, ticked);
  const dirty = changes.add.length + changes.remove.length > 0;
  const rows = pickerRows(included, candidates, query);
  const toggle = (id: string) => setTicked(t => { const n = new Set(t); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  async function save() {
    setSaving(true);
    setError('');
    try {
      onSaved(await readJson(await sendJson('/api/area-includes', 'POST', { nucleus: area, ...changes }), "Couldn't save."));
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Couldn't save.");
      setSaving(false);
    }
  }

  return (
    <Modal portal area={visible} onBackdropClick={onClose} onEscape={onClose} dirty={dirty} role="dialog" aria-modal="true" aria-labelledby="includes-title"
      style={{ background: 'white', borderRadius: 10, width: '100%', maxWidth: 480, maxHeight: '100%', display: 'flex', flexDirection: 'column', padding: 12, gap: 8 }}>
      <div id="includes-title" style={{ fontWeight: 700, fontSize: 17 }}>{area} includes</div>
      {included.length + candidates.length > 8 && (
        <input type="search" aria-label="Search nuclei" placeholder="Search" value={query} onChange={e => setQuery(e.target.value)}
          style={{ minHeight: 44, padding: '6px 10px', border: '1px solid #e2e8f0', borderRadius: 6, fontSize: 16 }} />
      )}
      <div style={{ overflowY: 'auto', overscrollBehavior: 'contain' }}>
        {rows.length === 0 && <div style={{ fontSize: 13, color: '#718096', padding: 8 }}>None to choose.</div>}
        {rows.map(r => {
          const where = includeWhere(r);
          return (
            <label key={r.id} style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 44, borderBottom: '1px solid #e2e8f0', cursor: 'pointer' }}>
              <input type="checkbox" checked={ticked.has(r.id)} disabled={saving} onChange={() => toggle(r.id)} style={{ width: 20, height: 20 }} />
              <span>{r.name}{where && <span style={{ color: '#718096' }}> (in {where})</span>}</span>
            </label>
          );
        })}
      </div>
      {error && <div role="alert" style={{ fontSize: 13, color: '#c53030' }}>{error}</div>}
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
        <button type="button" disabled={saving} onClick={onClose} style={btn('white', '#4a5568', '#cbd5e0')}>Cancel</button>
        <button type="button" disabled={saving || !dirty} onClick={() => void save()}
          style={{ ...btn('#3182ce', 'white'), fontWeight: 600, opacity: saving || !dirty ? 0.5 : 1 }}>{saving ? 'Saving…' : 'Save'}</button>
      </div>
    </Modal>
  );
}
