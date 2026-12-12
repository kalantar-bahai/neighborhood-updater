import { roleLabel } from '@/lib/people';

// The one question a move asks about the roles a person holds where they are leaving (coordinator 2026-12-12): the
// People card's move and the person menu's Move ask it alike, ticked by default; unticked, those roles end
// (rolesToClear). Only for the person picked: the household's roles are the owner's Q32, unanswered.
// at: the nucleus they leave, or null when it's this page's ("here"). Nothing when they hold no roles there.
export function KeepRoles({ name, roles, at, keep, disabled, onKeep }: {
  name: string; roles: string[]; at: string | null; keep: boolean; disabled: boolean; onKeep: (keep: boolean) => void;
}) {
  if (roles.length === 0) return null;
  return (
    <>
      <div>
        {name} is {roles.map(r => `${roleLabel(r).label} ${roleLabel(r).icon ?? ''}`.trim()).join(' and ')}{' '}
        {at ? `at ${at}.` : 'here.'}
      </div>
      <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <input type="checkbox" checked={keep} disabled={disabled} onChange={ev => onKeep(ev.target.checked)} />
        {at ? `Keep roles at ${at} (still working there)` : 'Keep roles here (still working in this nucleus)'}
      </label>
    </>
  );
}
