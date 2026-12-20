'use client';

import type { ReactNode } from 'react';
import type { NucleusSummary } from '@/types';
import { nucleiLabel, placeIdentity, srpCardTitle, type PlaceData } from '@/lib/place';
import { placeNuclei } from '@/lib/placeNuclei';
import { formatDate } from '@/lib/people';
import AppHeader from './AppHeader';
import CollapsibleCard from './CollapsibleCard';
import { Field } from './detail/fields';
import { NucleusGroupRows, type AddChild, type OpenState } from './NucleusGroup';

// A locality's or cluster's page (#492): its own page type, drawn with the nucleus page's cards. Read only for now.
// Which cards are open lives in AppClient, by the place's id, so coming back finds the page as it was.
export default function PlaceView({ place, rows, openState, addChild, onBack, onOpenNucleus, onOpenPlace }: {
  place: PlaceData;
  // The user's own nuclei; the place says which of them are in it.
  rows: NucleusSummary[];
  openState: OpenState;
  addChild: AddChild;
  onBack: () => void;
  onOpenNucleus: (name: string) => void;
  onOpenPlace: (id: string) => void;
}) {
  const card = (key: string, title: string, initial: boolean, body: ReactNode) => {
    const open = openState.open[key] ?? initial;
    return <CollapsibleCard title={title} open={open} onToggle={() => openState.onOpenChange(key, !open)}>{body}</CollapsibleCard>;
  };
  const isCluster = place.type === 'CLUSTER';
  const { nodes, unseen } = placeNuclei(rows, place.nucleusIds);
  const { srp } = place;

  return (
    <>
      <AppHeader title={place.name} onBack={onBack}>
        {!isCluster && (
          <div className="meta">{place.cluster.name}</div>
        )}
      </AppHeader>
      <div className="container">
        {card('identity', 'Identity', true, (
          <div className="field-grid-4">
            {placeIdentity(place).map(f => (
              <Field key={f.label} label={f.label} value={f.value} readonly note={f.note ? { text: f.note, title: f.note } : null} />
            ))}
          </div>
        ))}
        {srp && card('srp', srpCardTitle(place), false, (
          <>
            <div className="field-grid-4">
              {srp.facts.map(f => <Field key={f.label} label={f.label} value={f.value} readonly />)}
            </div>
            {srp.comments && (
              <div className="field" style={{ marginTop: 10 }}>
                <label>Comments</label>
                <div style={{ fontSize: 14, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{srp.comments}</div>
              </div>
            )}
            <p className="field-note" style={{ margin: '8px 0 0' }}>{srp.readOn ? `From SRP, ${formatDate(srp.readOn)}` : 'From SRP'}</p>
          </>
        ))}
        {card('nuclei', isCluster ? `Localities · ${place.localities.length}` : `Nuclei · ${place.nucleusIds.length}`, true, (
          <>
            {place.localities.map(l => (
              <button key={l.id} type="button" className="picker-item" onClick={() => onOpenPlace(l.id)}
                style={{ width: '100%', textAlign: 'left', font: 'inherit', minHeight: 44 }}>
                <span className="name">{l.name}</span>
                <span className="cluster-count">{nucleiLabel(l.nuclei)}</span>
              </button>
            ))}
            {/* Under the localities, the nuclei at the cluster itself: labelled, so they don't read as the last locality's. */}
            {place.localities.length > 0 && nodes.length > 0 && <div className="grouping-label" style={{ color: '#718096' }}>At the cluster</div>}
            {/* These rows are indented for a list under a parent; here they start at the edge. */}
            <div style={{ marginLeft: -16 }}>
              <NucleusGroupRows nodes={nodes} onSelect={onOpenNucleus} openState={openState} keyPrefix="nuclei" addChild={addChild} />
            </div>
            {unseen > 0 && <p className="field-note" style={{ margin: '4px 0 0' }}>{`${nucleiLabel(unseen)} you can't open`}</p>}
            {place.localities.length + place.nucleusIds.length === 0 && <p className="field-note" style={{ margin: 0 }}>None yet.</p>}
          </>
        ))}
      </div>
    </>
  );
}
