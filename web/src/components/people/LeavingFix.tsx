import { useState } from 'react';
import type { LeavingHousehold } from '@/lib/clusterNotebook';
import { readJson, sendJson } from '@/lib/apiClient';
import { birthdatePeople } from '@/lib/leaving';
import { BirthdateFix } from './BirthdateFix';
import { btn } from '@kalantar-bahai/activity-ui';

// What to do when SRP refused to take someone out of a family (#489): send it again, after their birthdates are checked
// when that is why. The same on the person and on the family they left; the words are leavingText's.
export function LeavingFix({ leaving, person, others, nucleus = null, onSent }: {
  leaving: LeavingHousehold; person: { id: string; name: string };
  // The family's members here, when the screen has them.
  others?: { id: string; name: string }[]; nucleus?: string | null; onSent: (now: LeavingHousehold | null) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const conflict = leaving.code === 'SRP_CONFLICT';
  async function send() {
    if (conflict && !window.confirm('Replace the changes made in SRP with this family as it is here?')) return;
    setBusy(true);
    setError('');
    try {
      const data = await readJson(await sendJson('/api/leaving-household', 'POST', { individualId: person.id }), "Couldn't send it again");
      onSent(data.leaving ?? null);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : String(e));
    }
    setBusy(false);
  }
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginTop: 6 }}>
      {birthdatePeople(leaving, person, others).map(p => <BirthdateFix key={p.id} id={p.id} name={p.name} nucleus={nucleus} />)}
      <button type="button" disabled={busy} onClick={() => void send()} style={{ ...btn('white', '#2b6cb0', '#bee3f8'), opacity: busy ? 0.5 : 1 }}>
        {conflict ? 'Keep ours' : 'Send again'}
      </button>
      <span style={{ fontSize: 12, color: '#718096' }}>Also sends that family&apos;s other refused changes.</span>
      {error && <div role="alert" style={{ fontSize: 12, color: '#c53030' }}>{error}</div>}
    </div>
  );
}
