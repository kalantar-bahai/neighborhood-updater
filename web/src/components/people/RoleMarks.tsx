import { DEVOTIONAL_HOST, FACILITATES, PARTICIPATES, RESIDENT, sortRoles, syncNote, type PersonRow } from '@/lib/people';
import { AGE_LABELS, roleLabel } from '@kalantar-bahai/activity-ui';

const TAG: React.CSSProperties = { fontSize: 11, color: '#4a5568', background: '#edf2f7', borderRadius: 8, padding: '1px 6px' };

export function RoleMarks({ row, isHome }: { row: Pick<PersonRow, 'placeSync' | 'cautionWarning' | 'isResident' | 'roles' | 'facilitates' | 'participates' | 'devotionalHost' | 'ageCategory' | 'hidden'>; isHome: boolean }) {
  const note = syncNote(row.placeSync);
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
      {row.cautionWarning && <span role="img" aria-label={`Caution: ${row.cautionWarning}`} title={row.cautionWarning}>⚠️</span>}
      {isHome && row.isResident && <span role="img" aria-label={RESIDENT.label} title={RESIDENT.label}>{RESIDENT.icon}</span>}
      {note?.tone === 'wait' && <span role="img" aria-label={note.text} title={note.text}>⏳</span>}
      {sortRoles(row.roles).map(role => {
        const { label, icon } = roleLabel(role);
        return icon
          ? <span key={role} role="img" aria-label={label} title={label}>{icon}</span>
          : <span key={role} title={label} style={TAG}>{label}</span>;
      })}
      {row.facilitates && <span role="img" aria-label={FACILITATES.label} title={FACILITATES.label}>{FACILITATES.icon}</span>}
      {row.participates && <span role="img" aria-label={PARTICIPATES.label} title={PARTICIPATES.label}>{PARTICIPATES.icon}</span>}
      {row.devotionalHost && (() => {
        const label = row.devotionalHost === 'CO_HOST' ? 'Devotional co-host' : DEVOTIONAL_HOST.label;
        return <span role="img" aria-label={label} title={label}>{DEVOTIONAL_HOST.icon}</span>;
      })()}
      {row.ageCategory && <span title={AGE_LABELS[row.ageCategory]} style={TAG}>{AGE_LABELS[row.ageCategory]}</span>}
      {row.hidden && <span title="Hidden here" style={TAG}>Hidden</span>}
    </span>
  );
}
