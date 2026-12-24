import { useEffect, useState } from 'react';
import type { PersonDetails } from '@/lib/clusterNotebook';
import { PersonView, detailsLoad, personBeforeDetails, personFromDetails, type PersonDetailsLoad } from './PersonView';
import { fetchDetails } from './people/api';
import type { Details } from './people/shared';
import { Modal, closeGuard, btn, PersonDetailsEditor } from '@kalantar-bahai/activity-ui';
import { editorParts } from './people/editorParts';

// A person found by Home's search (#220): the same details and Edit details as on the People card, and a link to their
// nucleus when they have one. No moves from here (owner, 2026-12-02): those stay on the nucleus's People card.
export function PersonPopup({ person, onOpenNucleus, onClose }: {
  // inSrp: from the search result, for the dot before the details arrive (Tags to fix has none: the dot waits).
  person: { id: string; name: string; nucleus: string | null; householdSize: number; inSrp?: boolean };
  // Left out where a nucleus can't be opened from (the Admin page): no "Open <nucleus>" button.
  onOpenNucleus?: (name: string) => void;
  // changed: something about the person was saved while it was open, so what shows them may need reading again (#514).
  onClose: (changed: boolean) => void;
}) {
  const [loaded, setLoaded] = useState<Details | null>(null);
  // Inspect (readOnly) or Edit details, both the one editor (Q191).
  const [editing, setEditing] = useState<{ readOnly: boolean } | null>(null);
  // Bumped after a menu action, to read the person again.
  const [reads, setReads] = useState(0);
  const [changed, setChanged] = useState(false);
  const close = () => onClose(changed);

  useEffect(() => {
    let live = true;
    // Always without a nucleus: confirmed with cluster-notebook 2026-12-02, that follows the search's own rule, while
    // the person's home nucleus may be one whose details the caller can't see (found through a role elsewhere).
    fetchDetails(null, person.id).then(d => { if (live) setLoaded(d); });
    return () => { live = false; };
  }, [person.id, reads]);

  // A note typed and not saved: closing asks first (Q194).
  const [notesDirty, setNotesDirty] = useState(false);
  const details: PersonDetails | null = loaded?.status === 'ok' && loaded.details ? loaded.details : null;
  const basics = details ? personFromDetails(details) : personBeforeDetails(person.id, person.name, person.inSrp ?? null, person.nucleus);
  // A popup always asks, so a 404 is a failure here, not silence as on the People card.
  const load: PersonDetailsLoad = !loaded ? { status: 'loading' }
    : loaded.status === 'none' ? { status: 'error', error: "Couldn't load details" } : detailsLoad(loaded);

  return (
    <>
      <Modal portal onBackdropClick={close} onEscape={close} dirty={notesDirty} role="dialog" aria-modal="true" aria-label={person.name}
        style={{ background: 'white', borderRadius: 10, width: '100%', maxWidth: 480, maxHeight: '90vh', overflowY: 'auto', padding: 12 }}>
        <PersonView person={basics} details={load} onOpenDetails={readOnly => setEditing({ readOnly })} onOpenNucleus={onOpenNucleus}
          onChanged={what => { if (what === 'gone') { onClose(true); return; } setChanged(true); setReads(n => n + 1); }}
          onNotesDirty={setNotesDirty}
          action={<button type="button" autoFocus onClick={closeGuard(close, notesDirty)} style={btn('white', '#4a5568', '#cbd5e0')}>Close</button>} />
      </Modal>
      {/* A sibling, not a child: Escape in Edit details must not also close this popup. */}
      {editing && details && (
        <PersonDetailsEditor {...editorParts} nucleus={null} details={details} inSrp={details.individual.inSrp} householdSize={person.householdSize} readOnly={editing.readOnly}
          onSaved={next => { setChanged(true); setLoaded({ personId: person.id, status: 'ok', details: next }); }} onClose={() => setEditing(null)} />
      )}
    </>
  );
}
