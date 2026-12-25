import { useState } from 'react';
import { sendJson } from '@/lib/apiClient';
import type { PersonDetails } from '@/lib/clusterNotebook';
import { btn } from '@kalantar-bahai/activity-ui';

// "Record location here" (stage 4b), under Address in Edit details: the phone's position, with the person's permission,
// for the address as saved (shared by its building, or its street and number). Separate from Save: it records at once.
// canLocate: the address as saved is one that can take a location, and it is the one typed.
export function RecordLocation({ nucleus, details, canLocate, disabled, onRecorded }: {
  nucleus: string | null; details: PersonDetails; canLocate: boolean; disabled: boolean;
  onRecorded: (next: PersonDetails) => void;
}) {
  // Waiting for the phone's position or the save, and what went wrong.
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState('');
  function recordLocation() {
    if (locating) return;
    if (!('geolocation' in navigator)) { setLocationError('Location not available'); return; }
    setLocating(true);
    setLocationError('');
    navigator.geolocation.getCurrentPosition(async pos => {
      try {
        const res = await sendJson('/api/person-location', 'POST', {
          nucleus, individualId: details.individual.id, lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy,
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.location) { setLocationError(data.error || "Couldn't record the location."); return; }
        onRecorded({ ...details, location: data.location });
      } catch {
        setLocationError('No connection. Nothing was recorded.');
      } finally {
        setLocating(false);
      }
    }, () => { setLocating(false); setLocationError('Location not available'); }, { enableHighAccuracy: true, timeout: 20_000, maximumAge: 0 });
  }
  return (
    <>
      {canLocate && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" disabled={disabled || locating} onClick={recordLocation} style={btn('white', '#2b6cb0', '#bee3f8')}>
            {locating ? 'Recording…' : 'Record location here'}
          </button>
          {details.location && (
            <span style={{ fontSize: 13, color: '#718096' }}>
              Recorded {new Date(details.location.recordedAt).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })}
            </span>
          )}
        </div>
      )}
      {locationError && <div role="alert" style={{ fontSize: 13, color: '#c53030' }}>{locationError}</div>}
    </>
  );
}
