import { useEffect, useState } from 'react';
import type { AreaCounty, Included, IncludedLocality, IncludeCandidates } from '@/lib/clusterNotebook';
import { countyPickerRows, includeChanges, includeWhere, localityPickerRows, pickerRows } from '@/lib/areaIncludes';
import { apiFetch, readJson, sendJson } from '@/lib/apiClient';
import { Modal, useVisibleArea, btn } from '@kalantar-bahai/activity-ui';

export type IncludesAnswer = { includes: { nuclei: Included[]; others: number; localities: IncludedLocality[]; counties: AreaCounty[] } };

// Change what an Area includes (#550): what it includes, ticked, and the nuclei this user may add (cluster-notebook
// decides which), read when it opens. Save sends what was added, then what was removed. If that read fails, what it
// includes can still be removed. On a cluster Area (#626) a Localities group follows, the same way: its whole
// localities ticked, the cluster's others this user may add unticked. A Counties group (#631) goes above it, the same
// way, by county name; the localities ticked are those linked by name (one there only through a county isn't).
export default function IncludesPicker({ area, included, includedLocalities, includedCounties, clusterArea, onSaved, onClose }: {
  area: string; included: Included[]; includedLocalities: IncludedLocality[]; includedCounties: AreaCounty[]; clusterArea: boolean;
  onSaved: (next: IncludesAnswer) => void; onClose: () => void;
}) {
  const [found, setFound] = useState<{ candidates: IncludeCandidates | null; error: string }>({ candidates: null, error: '' });
  useEffect(() => {
    let live = true;
    apiFetch(`/api/area-includes?nucleus=${encodeURIComponent(area)}&candidates=1`)
      .then(res => readJson(res, "Couldn't load the nuclei you may add."))
      .then((d: { candidates: IncludeCandidates }) => { if (live) setFound({ candidates: d.candidates, error: '' }); })
      .catch((e: unknown) => { if (live) setFound({ candidates: { nuclei: [], localities: [], counties: [] }, error: e instanceof Error ? e.message : "Couldn't load the nuclei you may add." }); });
    return () => { live = false; };
  }, [area]);
  const candidates = found.candidates?.nuclei ?? [];
  const localityCandidates = clusterArea ? found.candidates?.localities ?? [] : [];
  const countyCandidates = clusterArea ? found.candidates?.counties ?? [] : [];
  const loading = found.candidates === null;
  const visible = useVisibleArea();
  const before = included.map(i => i.id);
  const [ticked, setTicked] = useState(() => new Set(before));
  const byName = includedLocalities.filter(l => l.byName);
  const beforeLoc = byName.map(l => l.id);
  const [tickedLoc, setTickedLoc] = useState(() => new Set(beforeLoc));
  const beforeCounty = includedCounties.map(c => c.name);
  const [tickedCounty, setTickedCounty] = useState(() => new Set(beforeCounty));
  const [query, setQuery] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const changes = includeChanges(before, ticked);
  const loc = includeChanges(beforeLoc, tickedLoc);
  const county = includeChanges(beforeCounty, tickedCounty);
  const dirty = changes.add.length + changes.remove.length + loc.add.length + loc.remove.length + county.add.length + county.remove.length > 0;
  const rows = pickerRows(included, candidates, query);
  const locRows = localityPickerRows(byName, localityCandidates, query);
  const countyRows = countyPickerRows(includedCounties, countyCandidates, query);
  const flip = (id: string) => (t: Set<string>) => { const n = new Set(t); if (n.has(id)) n.delete(id); else n.add(id); return n; };
  const toggle = (id: string) => setTicked(flip(id));
  const toggleLoc = (id: string) => setTickedLoc(flip(id));
  const toggleCounty = (name: string) => setTickedCounty(flip(name));
  const groups = locRows.length + countyRows.length > 0;

  async function save() {
    setSaving(true);
    setError('');
    try {
      onSaved(await readJson(await sendJson('/api/area-includes', 'POST', { nucleus: area, ...changes, addLocalities: loc.add, removeLocalities: loc.remove, addCounties: county.add, removeCounties: county.remove }), "Couldn't save."));
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Couldn't save.");
      setSaving(false);
    }
  }

  return (
    <Modal portal area={visible} onBackdropClick={onClose} onEscape={onClose} dirty={dirty} role="dialog" aria-modal="true" aria-labelledby="includes-title"
      style={{ background: 'white', borderRadius: 10, width: '100%', maxWidth: 480, maxHeight: '100%', display: 'flex', flexDirection: 'column', padding: 12, gap: 8 }}>
      <div id="includes-title" style={{ fontWeight: 700, fontSize: 17 }}>{area} includes</div>
      {included.length + candidates.length + byName.length + localityCandidates.length + includedCounties.length + countyCandidates.length > 8 && (
        <input type="search" aria-label={groups ? 'Search nuclei and places' : 'Search nuclei'} placeholder="Search" value={query} onChange={e => setQuery(e.target.value)}
          style={{ minHeight: 44, padding: '6px 10px', border: '1px solid #e2e8f0', borderRadius: 6, fontSize: 16 }} />
      )}
      <div style={{ overflowY: 'auto', overscrollBehavior: 'contain' }}>
        {rows.length + locRows.length + countyRows.length === 0 && !loading && !found.error && <div style={{ fontSize: 13, color: '#718096', padding: 8 }}>None to choose.</div>}
        {groups && rows.length > 0 && <div style={GROUP}>Nuclei</div>}
        {rows.map(r => {
          const where = includeWhere(r);
          return (
            <label key={r.id} style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 44, borderBottom: '1px solid #e2e8f0', cursor: 'pointer' }}>
              <input type="checkbox" checked={ticked.has(r.id)} disabled={saving} onChange={() => toggle(r.id)} style={{ width: 20, height: 20 }} />
              <span>{r.name}{where && <span style={{ color: '#718096' }}> (in {where})</span>}</span>
            </label>
          );
        })}
        {countyRows.length > 0 && <div style={GROUP}>Counties</div>}
        {countyRows.map(r => (
          <label key={r.name} style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 44, borderBottom: '1px solid #e2e8f0', cursor: 'pointer' }}>
            <input type="checkbox" checked={tickedCounty.has(r.name)} disabled={saving} onChange={() => toggleCounty(r.name)} style={{ width: 20, height: 20 }} />
            <span>{r.name}<span style={{ color: '#718096' }}> · {r.localityCount} {r.localityCount === 1 ? 'locality' : 'localities'}</span></span>
          </label>
        ))}
        {locRows.length > 0 && <div style={GROUP}>Localities</div>}
        {locRows.map(r => (
          <label key={r.id} style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 44, borderBottom: '1px solid #e2e8f0', cursor: 'pointer' }}>
            <input type="checkbox" checked={tickedLoc.has(r.id)} disabled={saving} onChange={() => toggleLoc(r.id)} style={{ width: 20, height: 20 }} />
            <span>{r.name}</span>
          </label>
        ))}
        {loading && <div style={{ fontSize: 13, color: '#718096', padding: 8 }}>Loading…</div>}
      </div>
      {found.error && <div role="alert" style={{ fontSize: 13, color: '#c53030' }}>{found.error}</div>}
      {error && <div role="alert" style={{ fontSize: 13, color: '#c53030' }}>{error}</div>}
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
        <button type="button" disabled={saving} onClick={onClose} style={btn('white', '#4a5568', '#cbd5e0')}>Cancel</button>
        <button type="button" disabled={saving || !dirty} onClick={() => void save()}
          style={{ ...btn('#3182ce', 'white'), fontWeight: 600, opacity: saving || !dirty ? 0.5 : 1 }}>{saving ? 'Saving…' : 'Save'}</button>
      </div>
    </Modal>
  );
}

const GROUP = { fontSize: 13, fontWeight: 600, color: '#4a5568', padding: '10px 0 4px' } as const;
