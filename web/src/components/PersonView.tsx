'use client';

import { useRouter } from 'next/navigation';
import type { Participation, PersonDetails, PlaceSync } from '@/lib/clusterNotebook';
import { individualDisplayName } from '@/lib/personName';
import { syncNote } from '@/lib/people';
import { mergeWithUrl, personMenu } from '@/lib/personActions';
import { PersonPanel, personDetailsView, type DetailsState } from './PersonPanel';
import { ActivitiesSection } from './people/ActivitiesSection';
import { EyeIcon, ICON, PencilIcon, PersonMenu } from './PersonMenu';
import { useCanMerge } from './useCanMerge';

// One person, the same everywhere they are shown (#373, owner: "if we make a change in one, we expect it in the
// other"): the People card's panel, the person popup (Home search, Tags to fix) and the admin Roles card. Everything
// common is drawn here from the person's own data, so no screen can leave a part out:
// - name with the SRP dot and Archived tag;
// - age and Registered, checks, contact;
// - Neighborhood under Address (their home nucleus);
// - the held-move note;
// - one row of actions (Q191): Inspect (eye), Edit (pencil, when the server says canEdit), and "⋯" with Open <nucleus>
//   and Merge with…;
// - ACTIVITIES.
// A screen adds only its own: `action` and `nameExtra` in the header, and `children` (its sections) at the end. Where
// Inspect and Edit open is the screen's (onOpenDetails), and so is opening a nucleus (onOpenNucleus).

/** What every screen knows about the person, from a People-card row or from their details. null: not known yet (a
 * popup still loading), and that part waits rather than showing something wrong. */
export type PersonBasics = {
  id: string; name: string; inSrp: boolean | null; archived: boolean; placeSync: PlaceSync | null; participation: Participation[] | null;
  nucleus: string | null; // their home nucleus: the Neighborhood row and Open <nucleus>
};

/** A person's basics from their details; before those arrive, what the screen already knows. */
export const personFromDetails = (d: PersonDetails): PersonBasics => ({
  id: d.individual.id, name: individualDisplayName(d.individual), inSrp: d.individual.inSrp, archived: Boolean(d.archivedAt),
  placeSync: d.individual.placeSync ?? null, participation: d.participation ?? [], nucleus: d.homeNucleus?.name ?? null,
});

/** The person's details as a screen has them: not asked or not allowed (null), loading, failed, or here. */
export type PersonDetailsLoad = null | { status: 'loading' } | { status: 'error'; error: string } | { status: 'ready'; details: PersonDetails };

export function PersonView({ person, details, onOpenDetails, editDisabled = false, onOpenNucleus, here = null, action, nameExtra, onHeaderClick, children }: {
  person: PersonBasics; details: PersonDetailsLoad;
  // Required: Inspect (readOnly) and Edit open the screen's editor (the card keeps its outside the list, #173).
  onOpenDetails: (readOnly: boolean) => void; editDisabled?: boolean;
  // Where a nucleus can be opened (not on the Admin page): Open <nucleus> in the menu.
  onOpenNucleus?: (name: string) => void;
  // The nucleus whose page this is (the People card): no Open for it.
  here?: string | null;
  action?: React.ReactNode; nameExtra?: React.ReactNode; onHeaderClick?: () => void; children?: React.ReactNode;
}) {
  const router = useRouter();
  const canMerge = useCanMerge();
  const state: DetailsState = !details ? null
    : details.status === 'ready' ? { status: 'ready', view: personDetailsView(details.details) }
    : details;
  const held = syncNote(person.placeSync);
  const canInspect = details?.status === 'ready';
  const canEdit = canInspect && details.details.canEdit;
  const menu = personMenu({ nucleus: person.nucleus, canOpenNucleus: Boolean(onOpenNucleus), canMerge, here });
  const pick = (key: string) => {
    if (key === 'open' && person.nucleus) onOpenNucleus?.(person.nucleus);
    if (key === 'merge') router.push(mergeWithUrl(person.id));
  };
  return (
    <PersonPanel name={person.name} inSrp={person.inSrp} archived={person.archived} neighborhood={person.nucleus} nameExtra={nameExtra}
      details={state} action={action} onHeaderClick={onHeaderClick}>
      {held?.tone === 'held' && <div style={{ fontSize: 13, color: '#744210' }}>{held.detail}</div>}
      {(canInspect || menu.length > 0) && (
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          {canInspect && (
            <button type="button" aria-label="Inspect" title="Inspect" disabled={editDisabled} onClick={() => onOpenDetails(true)} style={ICON}><EyeIcon /></button>
          )}
          {canEdit && (
            <button type="button" aria-label="Edit" title="Edit" disabled={editDisabled} onClick={() => onOpenDetails(false)} style={ICON}><PencilIcon /></button>
          )}
          <PersonMenu items={menu} onPick={pick} />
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
export const personBeforeDetails = (id: string, name: string, inSrp: boolean | null = null, nucleus: string | null = null): PersonBasics =>
  ({ id, name, inSrp, archived: false, placeSync: null, participation: null, nucleus });

/** A screen's Details (fetchDetails) as the view takes it; a 404 ('none') shows no details block. */
export function detailsLoad(d: { status: 'loading' | 'none' | 'error' | 'ok'; details?: PersonDetails; error?: string } | null): PersonDetailsLoad {
  if (!d || d.status === 'none') return null;
  if (d.status === 'loading') return { status: 'loading' };
  if (d.status === 'error' || !d.details) return { status: 'error', error: d.error || "Couldn't load details" };
  return { status: 'ready', details: d.details };
}
