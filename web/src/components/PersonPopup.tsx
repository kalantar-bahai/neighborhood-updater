import { useEffect, useState } from 'react';
import type { PersonDetails } from '@/lib/clusterNotebook';
import Modal from './Modal';
import { PersonPanel, personDetailsView, type DetailsState } from './PersonPanel';
import { PersonDetailsEditor } from './people/PersonDetailsEditor';
import { SrpCheck } from './people/SrpActivities';
import { fetchDetails } from './people/api';
import { btn } from './people/shared';
import type { Details } from './people/shared';

// A person found by Home's search (#220): the same details and Edit details as on the People card, and a link to their
// nucleus when they have one. No moves from here (owner, 2026-12-02): those stay on the nucleus's People card.
export function PersonPopup({ person, onOpenNucleus, onClose, canCheckSrp = false }: {
  person: { id: string; name: string; nucleus: string | null; householdSize: number };
  // Left out where a nucleus can't be opened from (the Admin page): no "Open <nucleus>" button.
  onOpenNucleus?: (name: string) => void;
  onClose: () => void;
  // An Administrator: a "Check SRP" button for the person's activities in SRP (#327).
  canCheckSrp?: boolean;
}) {
  const [loaded, setLoaded] = useState<Details | null>(null);
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    let live = true;
    // Always without a nucleus: confirmed with cluster-notebook 2026-12-02, that follows the search's own rule, while
    // the person's home nucleus may be one whose details the caller can't see (found through a role elsewhere).
    fetchDetails(null, person.id).then(d => { if (live) setLoaded(d); });
    return () => { live = false; };
  }, [person.id]);

  const details: PersonDetails | null = loaded?.status === 'ok' && loaded.details ? loaded.details : null;
  const nucleus = details?.homeNucleus?.name ?? person.nucleus;
  const state: DetailsState = !loaded ? { status: 'loading' }
    : loaded.status === 'error' ? { status: 'error', error: loaded.error || "Couldn't load details" }
    : details ? { status: 'ready', view: personDetailsView(details) }
    : { status: 'error', error: "Couldn't load details" };

  return (
    <>
      <Modal portal onBackdropClick={onClose} onEscape={onClose} role="dialog" aria-modal="true" aria-label={person.name}
        style={{ background: 'white', borderRadius: 10, width: '100%', maxWidth: 480, maxHeight: '90vh', overflowY: 'auto', padding: 12 }}>
        <PersonPanel name={person.name} details={state}
          action={<button type="button" autoFocus onClick={onClose} style={btn('white', '#4a5568', '#cbd5e0')}>Close</button>}>
          {(details?.canEdit || (nucleus && onOpenNucleus)) && (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {details?.canEdit && (
                <button type="button" onClick={() => setEditing(true)} style={btn('white', '#3182ce', '#bee3f8')}>Edit details</button>
              )}
              {nucleus && onOpenNucleus && (
                <button type="button" onClick={() => onOpenNucleus(nucleus)} style={btn('white', '#3182ce', '#bee3f8')}>Open {nucleus}</button>
              )}
            </div>
          )}
          {canCheckSrp && details?.individual.inSrp && (
            <div className="pd-section">
              <div className="pd-section-label">Activities</div>
              <SrpCheck key={person.id} individualId={person.id} inSrp ownActivityIds={[]} />
            </div>
          )}
        </PersonPanel>
      </Modal>
      {/* A sibling, not a child: Escape in Edit details must not also close this popup. */}
      {editing && details && (
        <PersonDetailsEditor nucleus={null} details={details} inSrp={details.individual.inSrp} householdSize={person.householdSize}
          onSaved={next => setLoaded({ personId: person.id, status: 'ok', details: next })} onClose={() => setEditing(false)} />
      )}
    </>
  );
}
