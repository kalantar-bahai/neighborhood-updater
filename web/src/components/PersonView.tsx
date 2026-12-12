import type { Participation, PersonDetails, PlaceSync } from '@/lib/clusterNotebook';
import { individualDisplayName } from '@/lib/personName';
import { syncNote } from '@/lib/people';
import { PersonPanel, personDetailsView, type DetailsState } from './PersonPanel';
import { ActivitiesSection } from './people/ActivitiesSection';
import { btn } from './people/shared';

// One person, the same everywhere they are shown (#373, owner: "if we make a change in one, we expect it in the
// other"): the People card's panel, the person popup (Home search, Tags to fix) and the admin Roles card. Everything
// common is drawn here from the person's own data, so no screen can leave a part out:
// - name with the SRP dot and Archived tag;
// - age and Registered, checks, contact;
// - the held-move note;
// - Edit details (when the server says canEdit);
// - ACTIVITIES.
// A screen adds only its own: `action` and `nameExtra` in the header, `buttons` beside Edit details, and `children`
// (its sections) at the end.

/** What every screen knows about the person, from a People-card row or from their details. null: not known yet (a
 * popup still loading), and that part waits rather than showing something wrong. */
export type PersonBasics = {
  id: string; name: string; inSrp: boolean | null; archived: boolean; placeSync: PlaceSync | null; participation: Participation[] | null;
};

/** A person's basics from their details; before those arrive, what the screen already knows. */
export const personFromDetails = (d: PersonDetails): PersonBasics => ({
  id: d.individual.id, name: individualDisplayName(d.individual), inSrp: d.individual.inSrp, archived: Boolean(d.archivedAt),
  placeSync: d.individual.placeSync ?? null, participation: d.participation ?? [],
});

/** The person's details as a screen has them: not asked or not allowed (null), loading, failed, or here. */
export type PersonDetailsLoad = null | { status: 'loading' } | { status: 'error'; error: string } | { status: 'ready'; details: PersonDetails };

export function PersonView({ person, details, onEditDetails, editDisabled = false, action, nameExtra, onHeaderClick, buttons, children }: {
  person: PersonBasics; details: PersonDetailsLoad;
  // Required: where Edit details opens is the screen's (the card keeps its editor outside the list, #173).
  onEditDetails: () => void; editDisabled?: boolean;
  action?: React.ReactNode; nameExtra?: React.ReactNode; onHeaderClick?: () => void;
  buttons?: React.ReactNode; children?: React.ReactNode;
}) {
  const state: DetailsState = !details ? null
    : details.status === 'ready' ? { status: 'ready', view: personDetailsView(details.details) }
    : details;
  const held = syncNote(person.placeSync);
  const canEdit = details?.status === 'ready' && details.details.canEdit;
  return (
    <PersonPanel name={person.name} inSrp={person.inSrp} archived={person.archived} nameExtra={nameExtra} details={state}
      action={action} onHeaderClick={onHeaderClick}>
      {held?.tone === 'held' && <div style={{ fontSize: 13, color: '#744210' }}>{held.detail}</div>}
      {(canEdit || buttons) && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignSelf: 'flex-start' }}>
          {canEdit && <button type="button" disabled={editDisabled} onClick={onEditDetails} style={btn('white', '#3182ce', '#bee3f8')}>Edit details</button>}
          {buttons}
        </div>
      )}
      {person.participation && person.inSrp !== null && (
        <ActivitiesSection key={person.id} individualId={person.id} name={person.name} inSrp={person.inSrp} participation={person.participation} />
      )}
      {children}
    </PersonPanel>
  );
}

/** Before details arrive: only the name and, if the screen knows it, whether SRP has them. */
export const personBeforeDetails = (id: string, name: string, inSrp: boolean | null = null): PersonBasics =>
  ({ id, name, inSrp, archived: false, placeSync: null, participation: null });

/** A screen's Details (fetchDetails) as the view takes it; a 404 ('none') shows no details block. */
export function detailsLoad(d: { status: 'loading' | 'none' | 'error' | 'ok'; details?: PersonDetails; error?: string } | null): PersonDetailsLoad {
  if (!d || d.status === 'none') return null;
  if (d.status === 'loading') return { status: 'loading' };
  if (d.status === 'error' || !d.details) return { status: 'error', error: d.error || "Couldn't load details" };
  return { status: 'ready', details: d.details };
}
