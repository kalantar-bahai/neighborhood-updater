import { useEffect, useState } from 'react';
import type { NucleusSummary } from '@/types';
import { includedNucleiTitle } from '@/lib/cards';
import { includeWhere } from '@/lib/areaIncludes';
import { apiFetch, readJson } from '@/lib/apiClient';
import CollapsibleCard from '../CollapsibleCard';
import NucleusListRow from '../NucleusListRow';
import type { SetOpen } from './shared';
import IncludesPicker, { type IncludesAnswer } from './IncludesPicker';

// An Area's page (#550): what it includes, each with where it really sits, as rows like Home's. Change (when this user
// may add or remove any) opens the picker. onChanged lets the page read its cards again.
export default function IncludesCard({ area, canEdit, rows, open, setOpen, onOpenNucleus, onChanged }: {
  area: string; canEdit: boolean; rows: NucleusSummary[]; open: boolean; setOpen: SetOpen;
  onOpenNucleus: (name: string) => void; onChanged: () => void;
}) {
  const [data, setData] = useState<IncludesAnswer | null>(null);
  const [error, setError] = useState('');
  const [picking, setPicking] = useState(false);
  useEffect(() => {
    let live = true;
    apiFetch(`/api/area-includes?nucleus=${encodeURIComponent(area)}`)
      .then(res => readJson(res, "Couldn't load what it includes."))
      .then((d: IncludesAnswer) => { if (live) { setData(d); setError(''); } })
      .catch((e: unknown) => { if (live) setError(e instanceof Error ? e.message : "Couldn't load what it includes."); });
    return () => { live = false; };
  }, [area]);

  const nuclei = data?.includes.nuclei ?? [];
  const others = data?.includes.others ?? 0;
  // Someone who may edit the Area may add the candidates (cluster-notebook's list) and remove what is there.
  const canChange = canEdit && data !== null && (data.candidates.length > 0 || nuclei.length > 0);
  return (
    <CollapsibleCard
      title={<>
        {includedNucleiTitle(nuclei.length + others)}
        {canChange && (
          <button type="button" onClick={e => { e.stopPropagation(); setPicking(true); }}
            style={{ marginLeft: 8, fontSize: 13, color: '#2b6cb0', background: 'none', border: 'none', cursor: 'pointer', padding: '0 4px' }}>Change</button>
        )}
      </>}
      open={open} onToggle={() => setOpen(o => !o)} titleStyle={{ display: 'flex', alignItems: 'center' }}
      noBody={!error && nuclei.length === 0 && others === 0}
    >
      {error && <div role="alert" style={{ fontSize: 13, color: '#c53030' }}>{error}</div>}
      {nuclei.map(n => {
        const r = rows.find(x => x.nucleus === n.name);
        return r
          ? <div key={n.id} className="nested-group"><NucleusListRow r={r} onSelect={onOpenNucleus} where={includeWhere(n)} /></div>
          : <div key={n.id} className="nested-group" style={{ padding: '8px 12px' }}>{n.name}{includeWhere(n) && <span style={{ color: '#718096' }}> (in {includeWhere(n)})</span>}</div>;
      })}
      {others > 0 && <div style={{ fontSize: 13, color: '#718096', padding: '6px 12px' }}>+ {others} you can&apos;t see</div>}
      {picking && data && (
        <IncludesPicker area={area} included={nuclei} candidates={data.candidates}
          onClose={() => setPicking(false)}
          onSaved={next => { setData(next); setPicking(false); onChanged(); }} />
      )}
    </CollapsibleCard>
  );
}
