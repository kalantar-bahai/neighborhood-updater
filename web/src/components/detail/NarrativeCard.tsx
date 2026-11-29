import type { CommitField, FormState, SetField, SetOpen } from './shared';
import CollapsibleCard from '../CollapsibleCard';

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
    <CollapsibleCard
      title="Narrative"
      open={narrativeOpen}
      onToggle={() => setNarrativeOpen(o => !o)}
    >
      <div className="field">
        <textarea
          value={form.narrative || ''}
          onChange={canWrite ? e => set('narrative', e.target.value) : undefined}
          onBlur={canWrite ? () => commitField('narrative', 'Narrative') : undefined}
          readOnly={!canWrite}
          rows={6}
        />
      </div>
    </CollapsibleCard>
  );
}
