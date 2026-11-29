import type { CommitField, FormState, SetField, SetOpen } from './shared';

// Narrative
export default function NarrativeCard({ narrativeOpen, setNarrativeOpen, form, canWrite, set, commitField }: {
  narrativeOpen: boolean;
  setNarrativeOpen: SetOpen;
  form: FormState;
  canWrite: boolean;
  set: SetField;
  commitField: CommitField;
}) {
  return (
    <div className="card">
      <div
        className="card-header"
        onClick={() => setNarrativeOpen(o => !o)}
        style={{ cursor: 'pointer', userSelect: 'none' }}
      >
        <span><span style={{ fontSize: 11, marginRight: 6 }}>{narrativeOpen ? '▼' : '▶'}</span>Narrative</span>
      </div>
      {narrativeOpen && <div className="card-body">
        <div className="field">
          <textarea
            value={form.narrative || ''}
            onChange={canWrite ? e => set('narrative', e.target.value) : undefined}
            onBlur={canWrite ? () => commitField('narrative', 'Narrative') : undefined}
            readOnly={!canWrite}
            rows={6}
          />
        </div>
      </div>}
    </div>
  );
}
