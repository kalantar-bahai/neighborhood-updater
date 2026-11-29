import ToggleItem from './ToggleItem';
import type { CommitField, FormState, SetAndSave, SetField, SetOpen } from './shared';

// Additional Details
export default function DetailsCard({ detailsOpen, setDetailsOpen, form, canWrite, set, setAndSave, commitField }: {
  detailsOpen: boolean;
  setDetailsOpen: SetOpen;
  form: FormState;
  canWrite: boolean;
  set: SetField;
  setAndSave: SetAndSave;
  commitField: CommitField;
}) {
  return (
    <div className="card">
      <div
        className="card-header"
        onClick={() => setDetailsOpen(o => !o)}
        style={{ cursor: 'pointer', userSelect: 'none' }}
      >
        <span><span style={{ fontSize: 11, marginRight: 6 }}>{detailsOpen ? '▼' : '▶'}</span>Additional Details</span>
      </div>
      {detailsOpen && <div className="card-body">
        <div className="detail-grid">
          <ToggleItem label="Social Action" value={form.presence} notes={form.notesPresence} readonly={!canWrite}
            onToggle={v => setAndSave('presence', v, { presence: v }, 'Social Action')}
            onNotes={v => set('notesPresence', v)} onNotesBlur={() => commitField('notesPresence', 'Social Action notes')}
            info="Efforts aimed at improving an aspect of the social or economic life of the population, however modest or informal." />
          <ToggleItem label="Regular Gatherings / Festivals" value={form.gatherings} notes={form.notesGatherings} readonly={!canWrite}
            onToggle={v => setAndSave('gatherings', v, { gatherings: v }, 'Regular Gatherings / Festivals')}
            onNotes={v => set('notesGatherings', v)} onNotesBlur={() => commitField('notesGatherings', 'Regular Gatherings / Festivals notes')}
            info="Well-prepared community gatherings, camps, festivals, service projects, arts endeavours, and collective teaching initiatives that occur regularly, each according to its own rhythm, and with increasing frequency." />
        </div>
      </div>}
    </div>
  );
}
