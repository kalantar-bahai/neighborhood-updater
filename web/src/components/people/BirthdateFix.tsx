import { useState } from 'react';
import type { PersonDetails } from '@/lib/clusterNotebook';
import { fetchDetails } from './api';
import { btn, PersonDetailsEditor } from '@kalantar-bahai/activity-ui';
import { editorParts } from './editorParts';

// "Check <name>'s birthdate" (#486): beside a change SRP refused because it holds two birthdates for someone. Opens
// Edit details, where the date can be corrected, or sent again as it is.
export function BirthdateFix({ id, name, nucleus = null, onSaved }: { id: string; name: string; nucleus?: string | null; onSaved?: () => void }) {
  const [details, setDetails] = useState<PersonDetails | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function open() {
    setBusy(true);
    setError('');
    const d = await fetchDetails(nucleus, id);
    setBusy(false);
    if (d.status !== 'ok' || !d.details) setError(d.error || "Couldn't load their details.");
    else if (!d.details.canEdit) setError(`You can't edit ${name}'s details.`);
    else setDetails(d.details);
  }
  return (
    <>
      <button type="button" disabled={busy} onClick={() => void open()} style={{ ...btn('white', '#2b6cb0', '#bee3f8'), opacity: busy ? 0.5 : 1 }}>
        Check {name}&apos;s birthdate
      </button>
      {error && <div role="alert" style={{ fontSize: 12, color: '#c53030' }}>{error}</div>}
      {details && (
        <PersonDetailsEditor {...editorParts} nucleus={nucleus} details={details} inSrp={details.individual.inSrp} householdSize={details.individual.household?.members.length ?? 0} fixBirthdate
          onSaved={next => { setDetails(next); onSaved?.(); }} onClose={() => setDetails(null)} />
      )}
    </>
  );
}
