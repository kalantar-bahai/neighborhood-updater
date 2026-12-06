'use client';

import { useState } from 'react';
import type { ItemTagToFix } from '@/lib/clusterNotebook';
import { adminRead } from '@/lib/apiClient';
import { PersonPopup } from '../PersonPopup';
import { ROW_BTN, TAG } from './styles';

const MUTED: React.CSSProperties = { fontSize: 13, color: '#718096' };

// "Tags to fix in SRP" on the Items card (#278, cluster-notebook #240): people whose SRP comment tag no item reads,
// with what is written and what to write instead. Read only; a row goes once the tag is fixed in SRP and read again.
// It names people, so it is read when opened and kept only on the screen. A name opens the person's details.
export default function TagsToFix({ cluster }: { cluster: string }) {
  const [open, setOpen] = useState(false);
  const [tags, setTags] = useState<ItemTagToFix[] | null>(null);
  const [error, setError] = useState('');
  const [person, setPerson] = useState<{ id: string; name: string } | null>(null);

  async function toggle() {
    const next = !open;
    setOpen(next);
    if (!next) { setTags(null); return; }
    const { data, error: failed } = await adminRead(`/api/admin/item-tags?cluster=${encodeURIComponent(cluster)}`, "Couldn't load the tags to fix");
    setError(failed);
    if (!failed) setTags(data.tags);
  }

  return (
    <div>
      <button type="button" onClick={() => void toggle()} aria-expanded={open}
        style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', fontSize: 13, color: '#4a5568' }}>
        <span style={{ fontSize: 11, marginRight: 6 }}>{open ? '▼' : '▶'}</span>Tags to fix in SRP{tags ? ` · ${tags.length}` : ''}
      </button>
      {open && (
        <div style={{ paddingLeft: 18 }}>
          {error && (
            <div style={{ color: '#c53030', fontSize: 13, display: 'flex', gap: 8, alignItems: 'center' }}>
              <span>{error}</span><button type="button" onClick={() => { setOpen(false); void toggle(); }} style={ROW_BTN}>Try again</button>
            </div>
          )}
          {!tags && !error && <div style={{ ...MUTED, fontSize: 12 }}>Loading…</div>}
          {tags?.length === 0 && <div style={MUTED}>Every tag in SRP is read by an item.</div>}
          {tags?.map((t, i) => (
            <div key={`${t.individualId}:${i}`} style={{ padding: '6px 0', borderTop: '1px solid #edf2f7', fontSize: 14 }}>
              <div style={{ display: 'flex', gap: 8, alignItems: 'baseline', flexWrap: 'wrap' }}>
                <button type="button" onClick={() => setPerson({ id: t.individualId, name: t.name })}
                  style={{ background: 'none', border: 'none', padding: 0, font: 'inherit', color: '#2b6cb0', cursor: 'pointer', minHeight: 32 }}>{t.name}</button>
                {t.place && <span style={MUTED}>{t.place}</span>}
                {t.nearMiss && <span style={{ ...TAG, color: '#9c4221', background: '#fffaf0' }}>Check first</span>}
              </div>
              <div style={{ color: '#2d3748' }}>Written: <code>{t.written}</code></div>
              {t.suggested && <div style={{ color: '#2d3748' }}>Write instead: <code>{t.suggested}</code></div>}
              {t.unknown.length > 0 && <div style={MUTED}>No item knows: {t.unknown.join(', ')}</div>}
            </div>
          ))}
        </div>
      )}
      {person && <PersonPopup person={{ ...person, nucleus: null, householdSize: 1 }} canCheckSrp onClose={() => setPerson(null)} />}
    </div>
  );
}
