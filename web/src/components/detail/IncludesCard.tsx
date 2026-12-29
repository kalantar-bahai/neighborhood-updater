import { useState } from 'react';
import type { NucleusSummary } from '@/types';
import { includedTitle } from '@/lib/cards';
import { countyLine, includeWhere, localityLine } from '@/lib/areaIncludes';
import CollapsibleCard from '../CollapsibleCard';
import NucleusListRow from '../NucleusListRow';
import type { SetOpen } from './shared';
import IncludesPicker, { type IncludesAnswer } from './IncludesPicker';

// An Area's page (#550): what it includes, each with where it really sits, as rows like Home's. Change (when this user
// may edit the Area) opens the picker. onSaved hands the page the new answer, so it reads its cards again. A failed
// read shows below the title even when the card is closed, with Try again (onRetry), never as "· 0". A cluster Area
// (#626) may include whole localities too: each after the nuclei, with its nuclei and the people in none. Whole counties
// (#631) come before them, each with its locality count; a locality there only through a county isn't listed again.
export default function IncludesCard({ area, clusterArea, canEdit, data, error, rows, open, setOpen, onOpenNucleus, onSaved, onRetry }: {
  area: string; clusterArea: boolean; canEdit: boolean; data: IncludesAnswer | null; error: string; rows: NucleusSummary[]; open: boolean; setOpen: SetOpen;
  onOpenNucleus: (name: string) => void; onSaved: (next: IncludesAnswer) => void; onRetry?: () => void;
}) {
  const [picking, setPicking] = useState(false);
  const nuclei = data?.includes.nuclei ?? [];
  const others = data?.includes.others ?? 0;
  const localities = (data?.includes.localities ?? []).filter(l => l.byName);
  const counties = data?.includes.counties ?? [];
  // Someone who may edit the Area may add (the picker reads cluster-notebook's candidates) and remove what is there.
  const canChange = canEdit && data !== null;
  return (
    <CollapsibleCard
      title={<>
        {data ? includedTitle(nuclei.length + others + counties.length + localities.length) : 'Included'}
        {canChange && (
          <button type="button" onClick={e => { e.stopPropagation(); setPicking(true); }}
            style={{ marginLeft: 8, fontSize: 13, color: '#2b6cb0', background: 'none', border: 'none', cursor: 'pointer', padding: '0 4px' }}>Change</button>
        )}
      </>}
      open={open} onToggle={() => setOpen(o => !o)} titleStyle={{ display: 'flex', alignItems: 'center' }}
      noBody={nuclei.length === 0 && others === 0 && counties.length === 0 && localities.length === 0}
      after={<>
        {error && (
          <div role="alert" style={{ fontSize: 13, color: '#c53030', padding: '6px 12px' }}>
            {error}
            {onRetry && <button type="button" onClick={onRetry}
              style={{ marginLeft: 8, fontSize: 13, color: '#2b6cb0', background: 'none', border: 'none', cursor: 'pointer', padding: '0 4px' }}>Try again</button>}
          </div>
        )}
        {picking && data && (
        // The picker opens from the title, so it sits outside the body, which a closed card doesn't draw.
        <IncludesPicker area={area} included={nuclei} includedLocalities={data.includes.localities} includedCounties={counties} clusterArea={clusterArea}
          onClose={() => setPicking(false)}
          onSaved={next => { setPicking(false); onSaved(next); }} />
        )}
      </>}
    >
      {nuclei.map(n => {
        const r = rows.find(x => x.nucleus === n.name);
        return r
          ? <div key={n.id} className="nested-group"><NucleusListRow r={r} onSelect={onOpenNucleus} where={includeWhere(n)} /></div>
          : <div key={n.id} className="nested-group" style={{ padding: '8px 12px' }}>{n.name}{includeWhere(n) && <span style={{ color: '#718096' }}> (in {includeWhere(n)})</span>}</div>;
      })}
      {counties.map(c => <div key={`county:${c.name}`} className="nested-group" style={{ padding: '8px 12px' }}>{countyLine(c)}</div>)}
      {localities.map(l => (
        <div key={l.id} className="nested-group" style={{ padding: '8px 12px' }}>
          <div>{l.name}</div>
          <div style={{ fontSize: 13, color: '#718096' }}>{localityLine(l)}</div>
        </div>
      ))}
      {others > 0 && <div style={{ fontSize: 13, color: '#718096', padding: '6px 12px' }}>+ {others} you can&apos;t see</div>}
    </CollapsibleCard>
  );
}
