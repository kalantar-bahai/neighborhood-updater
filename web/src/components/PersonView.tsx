'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import type { LeavingHousehold, Participation, PersonDetails, PlaceSync } from '@/lib/clusterNotebook';
import { individualDisplayName } from '@/lib/personName';
import { hideRolesLine, placeCluster, syncNote, type PersonRow } from '@/lib/people';
import { hideLines, mergeWithUrl, personMenu, rolesHeldAt, type PersonMenuItem } from '@/lib/personActions';
import { archiveView } from '@/lib/archiveInSrp';
import { leavingText } from '@/lib/leaving';
import Modal from './Modal';
import { ArchiveDialog } from './people/ArchiveField';
import { LeavingFix } from './people/LeavingFix';
import { postHide } from './people/api';
import { DeleteDialog, HideDialog, MoveDialog } from './PersonDialogs';
import { PersonPanel, personDetailsView, type DetailsState } from './PersonPanel';
import { ActivitiesSection } from './people/ActivitiesSection';
import { NotesSection } from './people/NotesSection';
import { EyeIcon, ICON, PencilIcon, PersonMenu } from './PersonMenu';
import { useCanMerge } from './useCanMerge';

// One person, the same everywhere they are shown (#373, owner: "if we make a change in one, we expect it in the
// other"): the People card's panel, the person popup (Home search, Tags to fix) and the admin Roles card. Everything
// common is drawn here from the person's own data, so no screen can leave a part out:
// - name with the SRP dot and Archived tag;
// - age and Registered, checks, contact;
// - Neighborhood under Address (their home nucleus);
// - the held-move note, and someone's leaving a family while SRP doesn't have it (#489);
// - one row of actions (Q191): Inspect (eye), Edit (pencil, when the server says canEdit), and "⋯" with Open <nucleus>,
//   Hide from / Unhide from, Merge with…, Archive… and Delete…, each only when the server says the user may (#431);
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

export function PersonView({ person, details, onOpenDetails, onChanged, editDisabled = false, onOpenNucleus, here = null, action, nameExtra, onHeaderClick, children, onNotesDirty, offerAdd = true, dot }: {
  person: PersonBasics; details: PersonDetailsLoad;
  // Required: Inspect (readOnly) and Edit open the screen's editor (the card keeps its outside the list, #173).
  onOpenDetails: (readOnly: boolean) => void; editDisabled?: boolean;
  // After a menu action: 'details' changed (read them, and the list, again), or 'gone' (deleted: close). 'sent': a
  // leaving was sent to SRP again (#489), already shown here; the person stays open, with anything ticked in it.
  // person: after a hide or unhide, the person as they now are there (the People card updates its list at once).
  onChanged: (what: 'details' | 'gone' | 'sent', person?: PersonRow) => void;
  // Where a nucleus can be opened (not on the Admin page): Open <nucleus> in the menu.
  onOpenNucleus?: (name: string) => void;
  // The nucleus whose page this is (the People card): no Open for it.
  here?: string | null;
  action?: React.ReactNode; nameExtra?: React.ReactNode; onHeaderClick?: () => void; children?: React.ReactNode;
  // A note typed and not saved (Q194): the screen asks before closing.
  onNotesDirty?: (dirty: boolean) => void;
  // false: no "Add to a nucleus…" here, where the screen has its own way to place them (the People card's Resident tick).
  offerAdd?: boolean;
  // The screen's own status dot for the header (PersonPanel).
  dot?: React.ReactNode;
}) {
  const router = useRouter();
  const canMerge = useCanMerge();
  const [dialog, setDialog] = useState<PersonMenuItem | null>(null);
  const [failure, setFailure] = useState('');
  const state: DetailsState = !details ? null
    : details.status === 'ready' ? { status: 'ready', view: personDetailsView(details.details) }
    : details;
  const held = syncNote(person.placeSync);
  const canInspect = details?.status === 'ready';
  const canEdit = canInspect && details.details.canEdit;
  const d = canInspect ? details.details : null;
  // Sent to SRP again here: cluster-notebook's answer, until the details are next read.
  const [resent, setResent] = useState<{ of: PersonDetails | null; now: LeavingHousehold | null } | null>(null);
  const leaving = resent && resent.of === d ? resent.now : d?.leavingHousehold ?? null;
  const cluster = placeCluster(d?.individual.place);
  const menu = personMenu({
    nucleus: person.nucleus, canOpenNucleus: Boolean(onOpenNucleus), canMerge, here,
    hideAt: d?.hideAt?.map(n => n.name) ?? [], unhideAt: d?.unhideAt?.map(n => n.name) ?? [],
    archive: d && archiveView(d) === 'offer' ? (d.archivedAt ? 'unarchive' : 'archive') : null,
    canDelete: d?.deleteRefusal === null && cluster !== null,
    canMove: Boolean(d?.canMove) && cluster !== null,
  });
  // Someone with no nucleus whom the user may place: "Add to a nucleus…" as a button of its own (Q191).
  const canAdd = offerAdd && !person.nucleus && Boolean(d?.canMove) && cluster !== null;
  // Who moves too: the rest of their household, first names only (the pictures: "Also moves: Ravi, Lena").
  const alsoMoves = (d?.individual.household?.members ?? []).filter(m => m.id !== person.id).map(m => m.firstName ?? individualDisplayName(m));
  // Hide and Unhide can come once per nucleus, so an item is picked by its place in the menu.
  const pick = (item: PersonMenuItem) => {
    setFailure('');
    if (item.key === 'open' && person.nucleus) onOpenNucleus?.(person.nucleus);
    else if (item.key === 'merge') router.push(mergeWithUrl(person.id));
    // Unhide asks nothing, as before.
    else if (item.key === 'unhide' && item.nucleus) {
      postHide(item.nucleus, person.id, false).then(p => onChanged('details', p), (e: unknown) => setFailure(e instanceof Error ? e.message : "Couldn't unhide"));
    } else setDialog(item);
  };
  const closeDialog = () => setDialog(null);
  return (
    <PersonPanel name={person.name} inSrp={person.inSrp} archived={person.archived} neighborhood={person.nucleus} nameExtra={nameExtra}
      details={state} action={action} onHeaderClick={onHeaderClick} dot={dot}>
      {leaving && (leaving.status === 'WAITING'
        ? <div style={{ fontSize: 13, color: '#4a5568' }}>⏳ {leavingText(leaving, person.name, false)}</div>
        : <div>
            <div style={{ fontSize: 13, color: '#c53030' }}>{leavingText(leaving, person.name, canEdit)}</div>
            {canEdit && <LeavingFix leaving={leaving} person={{ id: person.id, name: person.name }}
              onSent={now => { setResent({ of: d, now }); onChanged('sent'); }} />}
          </div>)}
      {held?.tone === 'held' && <div style={{ fontSize: 13, color: '#744210' }}>{held.detail}</div>}
      {/* Who hid them, when and why: what tells you whether to unhide (coordinator, #392). */}
      {/* From PersonDetails (cluster-notebook #435), so the card, the popup and Roles say the same. */}
      {hideLines(d, here ?? null).map(line => <div key={line} style={{ fontSize: 13, color: '#4a5568' }}>{line}</div>)}
      {(canInspect || menu.length > 0 || canAdd) && (
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          {canInspect && (
            <button type="button" aria-label="Inspect" title="Inspect" disabled={editDisabled} onClick={() => onOpenDetails(true)} style={ICON}><EyeIcon /></button>
          )}
          {canEdit && (
            <button type="button" aria-label="Edit" title="Edit" disabled={editDisabled} onClick={() => onOpenDetails(false)} style={ICON}><PencilIcon /></button>
          )}
          {canAdd && (
            <button type="button" onClick={() => setDialog({ key: 'move', label: 'Add to a nucleus…' })}
              // One line at 390px, between the icons and "⋯" (coordinator, #394).
              style={{ minHeight: 44, padding: '8px 10px', borderRadius: 8, border: 'none', background: '#3182ce', color: 'white', fontWeight: 600, fontSize: 14, cursor: 'pointer', whiteSpace: 'nowrap', flexShrink: 0 }}>
              Add to a nucleus…
            </button>
          )}
          <PersonMenu items={menu.map((it, i) => ({ key: String(i), label: it.label }))} onPick={k => pick(menu[Number(k)])} />
        </div>
      )}
      {failure && <div role="alert" style={{ fontSize: 13, color: '#c53030' }}>{failure}</div>}
      {dialog && d && (
        <Modal light portal onBackdropClick={closeDialog} onEscape={closeDialog} role="dialog" aria-modal="true" aria-label={dialog.label}
          style={{ width: '100%', maxWidth: 420 }}>
          {dialog.key === 'hide' && dialog.nucleus && (
            <HideDialog name={person.name} individualId={person.id} nucleus={dialog.nucleus} onDone={p => onChanged('details', p)} onClose={closeDialog}
              rolesLine={hideRolesLine(person.name, rolesHeldAt(d, dialog.nucleus).roles)} />
          )}
          {(dialog.key === 'archive' || dialog.key === 'unarchive') && (
            <ArchiveDialog details={d} onChanged={() => onChanged('details')} onClose={closeDialog} />
          )}
          {dialog.key === 'move' && cluster && (
            <MoveDialog title={person.nucleus ? `Move ${person.name}` : `Add ${person.name} to a nucleus`} name={person.name} individualId={person.id} cluster={cluster}
              current={person.nucleus} here={here} alsoMoves={alsoMoves} oldRoles={rolesHeldAt(d, person.nucleus).changeable} onDone={() => onChanged('details')} onClose={closeDialog} />
          )}
          {dialog.key === 'delete' && cluster && (
            <DeleteDialog name={person.name} individualId={person.id} cluster={cluster} onDone={() => onChanged('gone')} onClose={closeDialog} />
          )}
        </Modal>
      )}
      {person.participation && person.inSrp !== null && (
        <ActivitiesSection key={`activities:${person.id}`} individualId={person.id} name={person.name} inSrp={person.inSrp} participation={person.participation} />
      )}
      {/* Notes (Q194): under ACTIVITIES, the same on every screen; once the details say how many and who may add.
          Left out for someone who sees none and may not add one: an LSA never gets notes, so a 0 would mislead (#502). */}
      {d && ((d.noteCount ?? 0) > 0 || d.canAddNote === true) && (
        <NotesSection key={`notes:${person.id}`} individualId={person.id} nucleus={here ?? null} count={d.noteCount ?? 0} canAdd={d.canAddNote === true} onDirty={onNotesDirty} />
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
