import type { ComponentProps, ReactNode } from 'react';
import { createPortal } from 'react-dom';
import ConcentricRainbow, { type AlignedLabel } from '../ConcentricRainbow';
import ConcentricDiagram from './diagrams/ConcentricDiagram';
import AlignedConcentricDiagram, { type AlignedRingContent } from './diagrams/AlignedConcentricDiagram';
import { IcoDiagram, IcoDiagram2, IcoDiagram3 } from './icons';
import type { EstimateEdit, EstimateKey, SetOpen } from './shared';

// Concentric Circles -- one card showing any of the three diagram types,
// switched via the small buttons below (moved here from the page header,
// 2026-10-08, where each used to open its own full-screen modal instead).
export default function ConcentricCirclesCard({ diagramCardOpen, setDiagramCardOpen, diagramType, setDiagramType, diagramData, alignedRings, alignedResiding, rainbowLabels, groupNoteLine, estimateEdit, setEstimateEdit, saveEstimate, ESTIMATE_LABELS }: {
  diagramCardOpen: boolean;
  setDiagramCardOpen: SetOpen;
  diagramType: 'simple' | 'aligned' | 'rainbow';
  setDiagramType: (type: 'simple' | 'aligned' | 'rainbow') => void;
  diagramData: ComponentProps<typeof ConcentricDiagram>['data'];
  alignedRings: AlignedRingContent[];
  alignedResiding: AlignedLabel;
  rainbowLabels: AlignedLabel[];
  groupNoteLine: ReactNode;
  estimateEdit: EstimateEdit | null;
  setEstimateEdit: (edit: EstimateEdit | null) => void;
  saveEstimate: () => void;
  ESTIMATE_LABELS: Record<EstimateKey, string>;
}) {
  return (
    <div className="card">
      <div
        className="card-header"
        onClick={() => setDiagramCardOpen(o => !o)}
        style={{ cursor: 'pointer', userSelect: 'none' }}
      >
        <span><span style={{ fontSize: 11, marginRight: 6 }}>{diagramCardOpen ? '▼' : '▶'}</span>Concentric Circles</span>
      </div>
      {diagramCardOpen && (
        <div className="card-body">
          <div style={{ display: 'flex', gap: 6, marginBottom: 12 }}>
            {([
              ['simple', IcoDiagram, 'Concentric Circles'],
              ['aligned', IcoDiagram2, 'Concentric Circles (Aligned)'],
              ['rainbow', IcoDiagram3, 'Concentric Circles (Rainbow)'],
            ] as const).map(([type, Icon, title]) => {
              const active = diagramType === type;
              return (
                <button
                  key={type}
                  onClick={e => { e.stopPropagation(); setDiagramType(type); }}
                  title={title} aria-label={title}
                  style={{
                    display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                    color: active ? '#2b6cb0' : '#a0aec0',
                    background: active ? '#ebf8ff' : 'none',
                    border: `1px solid ${active ? '#90cdf4' : '#e2e8f0'}`,
                    borderRadius: 6, padding: '5px 7px', cursor: 'pointer',
                  }}
                >
                  <Icon />
                </button>
              );
            })}
          </div>
          {diagramType === 'simple' && <ConcentricDiagram data={diagramData} />}
          {diagramType === 'aligned' && <AlignedConcentricDiagram rings={alignedRings} residing={alignedResiding} />}
          {diagramType === 'rainbow' && <ConcentricRainbow labels={rainbowLabels} />}
          {groupNoteLine}
          {estimateEdit && createPortal(
            <div onClick={() => setEstimateEdit(null)} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.3)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 16 }}>
              <form
                onClick={e => e.stopPropagation()}
                onSubmit={e => { e.preventDefault(); saveEstimate(); }}
                style={{ background: 'white', borderRadius: 8, padding: 16, width: '100%', maxWidth: 320, display: 'flex', flexDirection: 'column', gap: 10 }}
              >
                <label style={{ fontWeight: 600, fontSize: 14 }} htmlFor="estimate-edit">{ESTIMATE_LABELS[estimateEdit.key]}</label>
                <input
                  id="estimate-edit" type="text" inputMode="numeric" autoFocus value={estimateEdit.value}
                  onChange={e => setEstimateEdit({ ...estimateEdit, value: e.target.value, error: '' })}
                  style={{ border: '1px solid #cbd5e0', borderRadius: 6, background: 'white', padding: '6px 8px', fontSize: 16, color: '#2d3748' }}
                />
                {estimateEdit.error && <div style={{ fontSize: 12, color: '#c53030' }}>{estimateEdit.error}</div>}
                <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                  <button type="button" onClick={() => setEstimateEdit(null)} style={{ padding: '6px 12px', borderRadius: 6, border: '1px solid #cbd5e0', background: 'white', color: '#4a5568', cursor: 'pointer' }}>Cancel</button>
                  <button type="submit" style={{ padding: '6px 12px', borderRadius: 6, border: '1px solid #3182ce', background: '#3182ce', color: 'white', cursor: 'pointer' }}>Save</button>
                </div>
              </form>
            </div>,
            document.body,
          )}
        </div>
      )}
    </div>
  );
}
