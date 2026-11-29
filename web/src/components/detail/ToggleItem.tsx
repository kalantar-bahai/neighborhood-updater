import { InfoTip } from './fields';

export default function ToggleItem({ label, value, notes, onToggle, onNotes, onNotesBlur, readonly, info }: {
  label: string; value: string; notes: string;
  onToggle: (v: string) => void; onNotes: (v: string) => void; onNotesBlur?: () => void; readonly?: boolean; info?: string;
}) {
  const isYes = (value || '').toLowerCase() === 'yes';
  const isNo  = !isYes;
  return (
    <div className="detail-item">
      <div className="q">{label}{info && <InfoTip text={info} />}</div>
      <div className="toggle-row">
        <button className={`tb${isYes ? ' yes' : ''}`} onClick={() => onToggle('Yes')} disabled={readonly}>Yes</button>
        <button className={`tb${isNo ? ' no' : ''}`} onClick={() => onToggle('No')} disabled={readonly}>No</button>
      </div>
      <textarea value={notes || ''} onChange={e => onNotes(e.target.value)} onBlur={onNotesBlur} readOnly={readonly} />
    </div>
  );
}
