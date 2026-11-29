import type { RefObject, ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { NucleusDetail, Worker } from '@/types';
import type { PermissionSet } from '@/lib/access';
import { identityControls, typeLabel } from '@/lib/nucleusIdentity';
import type { pushToSrpMode } from '@/lib/srp';
import { Field, SelectField } from './fields';
import ParentOptions from './ParentOptions';
import type { FormState, SetAndSave, SetField, SetOpen } from './shared';

const STAGE_OPTIONS = ['', 'Potential/1', 'Initial/2', 'Emerging/3', 'Expanding/4', 'Advanced/5', 'Advanced+/6'];

// Identity
export default function IdentityCard({ identityOpen, setIdentityOpen, form, detail, permissions, set, setAndSave, controls, currentLocalityId, srpLabelExtra, canRename, commitName, changeType, contactNames, setShowContactModal, abmAssistantNames, setShowAbmAssistantModal, openParent, parentInputRef, parentOpen, onParentFocus, onParentChange, onParentBlur, parentChoices, parentQuery, pickParent, membersIn, setMembersIn, membersOnTypeChange, srpState, srpMessage, srpOutOfStep, pushMode, pushing, pushToSrp }: {
  identityOpen: boolean;
  setIdentityOpen: SetOpen;
  form: FormState;
  detail: NucleusDetail;
  permissions: PermissionSet;
  set: SetField;
  setAndSave: SetAndSave;
  controls: ReturnType<typeof identityControls>;
  currentLocalityId: string;
  srpLabelExtra: ReactNode;
  canRename: boolean;
  commitName: () => void;
  changeType: (to: string) => void;
  contactNames: Worker[];
  setShowContactModal: (show: boolean) => void;
  abmAssistantNames: Worker[];
  setShowAbmAssistantModal: (show: boolean) => void;
  openParent: ReactNode;
  parentInputRef: RefObject<HTMLInputElement | null>;
  parentOpen: boolean;
  onParentFocus: () => void;
  onParentChange: (typed: string) => void;
  onParentBlur: () => void;
  parentChoices: string[];
  parentQuery: string;
  pickParent: (name: string) => void;
  membersIn: { text: string } | null;
  setMembersIn: (value: null) => void;
  membersOnTypeChange: (choice: 'MOVE_IN' | 'END') => void;
  srpState: NucleusDetail['srp']['state'];
  srpMessage: string | null;
  srpOutOfStep: string | null;
  pushMode: ReturnType<typeof pushToSrpMode>;
  pushing: boolean;
  pushToSrp: () => void;
}) {
  return (
    <div className="card">
      <div
        className="card-header"
        onClick={() => setIdentityOpen(o => !o)}
        style={{ cursor: 'pointer', userSelect: 'none' }}
      >
        <span><span style={{ fontSize: 11, marginRight: 6 }}>{identityOpen ? '▼' : '▶'}</span>Identity</span>
      </div>
      {identityOpen && <div className="card-body">
        <div className="field-grid-4">
          {/* Grouping/Cluster/PG/Cluster Code are all read-only: Grouping/Cluster/PG
              because cluster-notebook derives them from Cluster.groupOfClusters/name/
              growthMilestone with no mutation for any of the three (2026-09-13); Cluster
              Code because it's not a stored field at all, just the first token of
              cluster.name, computed in nucleusFieldsFromClusterNotebook (data.ts).
              Cluster is chosen once, at creation time, via CreateNucleusModal
              (createNucleus needs a clusterName) -- not editable here afterward,
              2026-09-14. */}
          <Field label="Grouping"     value={form.grouping}    readonly />
          <Field label="Cluster Code" value={form.clusterCode} readonly />
          <Field label="Cluster"      value={form.cluster}     readonly />
          <Field label="PG"           value={form.pg}          readonly />
        </div>
        <div className="field-grid-4">
          {/* Location replaces Locality here, 2026-10-08 -- Locality was always
              just a read-only derived VIEW of Location (walking up from it until
              a Locality is found), and showing both was redundant now that
              Location itself is editable. Every nucleus has one now (at minimum
              its own Cluster) -- cluster-notebook commit c40fb54, 2026-10-08,
              superseding their own earlier "null is legitimate" guidance, so
              there's no "none" option any more; a Cluster/Locality/Setting name
              is the only kind of choice. The tree (detail.locationOptions) is
              already scoped to this nucleus's own cluster and to what this
              caller can read -- confirmed with cluster-notebook directly.
              Nucleus (the name itself) is cluster-notebook's canonical identifier.
              Confirmed with cluster-notebook 2026-11-18 (#39): updateNucleus { name } renames
              any nucleus at once (a home nucleus's SRP rename follows); see canRenameNucleus. */}
          {/* Confirmed with cluster-notebook 2026-11-26: a Neighborhood is always at its own Setting, so
              until it is in SRP it picks a Locality (localityId); only Network and Population nuclei
              choose the Cluster or a Locality as Location, never a Setting. See lib/nucleusIdentity. */}
          {controls.place === 'locality' ? (
            <div className="field">
              <label style={{ display: 'inline-flex', alignItems: 'center' }}>Locality{srpLabelExtra}</label>
              <select
                value={currentLocalityId}
                onChange={e => {
                  const locality = detail.locationOptions.find(l => l.id === e.target.value);
                  if (locality) setAndSave('locality', locality.name, { identity: { localityId: locality.id } }, 'Locality', true);
                }}
              >
                {!currentLocalityId && <option value="">—</option>}
                {detail.locationOptions.map(locality => (
                  <option key={locality.id} value={locality.id}>{locality.name}</option>
                ))}
              </select>
            </div>
          ) : controls.place === 'location' ? (
            <div className="field">
              <label style={{ display: 'inline-flex', alignItems: 'center' }}>Location{srpLabelExtra}</label>
              <select
                value={form.locationName}
                onChange={e => setAndSave('locationName', e.target.value, { identity: { location: e.target.value } }, 'Location', true)}
              >
                <option value={form.cluster}>— This cluster ({form.cluster}) —</option>
                {detail.locationOptions.map(locality => (
                  <option key={locality.name} value={locality.name}>{locality.name} (locality)</option>
                ))}
              </select>
            </div>
          ) : (
            <Field label="Location" labelExtra={srpLabelExtra} value={form.locationName} readonly />
          )}
          <Field
            label="Nucleus"
            value={form.nucleus}
            readonly={!canRename}
            onChange={canRename ? v => set('nucleus', v) : undefined}
            onBlur={canRename ? commitName : undefined}
          />
          {/* Type: Neighborhood is offered only with a Locality, and changes to or from
              Neighborhood ask about members first (changeType, lib/nucleusIdentity). */}
          {controls.typeOptions
            ? <SelectField label="Type" value={form.nucleusType} options={controls.typeOptions} onChange={changeType} optionLabel={typeLabel} />
            : <Field label="Type" value={typeLabel(form.nucleusType)} readonly />
          }
          {permissions.canChangeIdentity
            ? <SelectField label="Stage" value={form.stage} options={STAGE_OPTIONS} onChange={v => setAndSave('stage', v, { stage: v }, 'Stage')} />
            : <Field label="Stage" value={form.stage} readonly />
          }
        </div>
        <div className="field-grid-4">
          <Field
            label="Contact"
            value={contactNames[0]?.name ?? ''}
            readonly
            onLabelClick={permissions.canAssignRoles && permissions.assignableRoles.includes('contact') ? () => setShowContactModal(true) : undefined}
          />
          {/* Derived from the Contact Individual's own email field -- no separate
              stored value, so there's nothing to edit here directly. */}
          <Field label="Contact Email" value={contactNames[0]?.email ?? ''} readonly />
          {/* Read-only everywhere: sourced from cluster-notebook's Cluster.auxiliaryBoardMembers
              (plain text, comma-separated "<Name> (<Portfolio>)" entries, no mutation) -- same
              treatment as Grouping/Cluster/PG above. */}
          <Field label="Auxiliary Board Member(s)" value={form.auxBoard} readonly />
          <Field
            label="ABm Assistant"
            value={abmAssistantNames.map(w => w.name).join(', ')}
            readonly
            onLabelClick={permissions.canAssignRoles && permissions.assignableRoles.includes('abm-assistant') ? () => setShowAbmAssistantModal(true) : undefined}
          />
        </div>
        {/* Parent Nucleus ("pocket grouping") -- data/save plumbing already
            existed (the picker already reads it to group nuclei), but nothing
            ever let a user SET it until now, 2026-10-08. A search box with its options
            listed under it (owner, 2026-11-28; the native datalist barely shows on a
            phone): focus lists every choice, typing filters, a tap saves. */}
        <div className="field-grid-2">
          {permissions.canChangeIdentity ? (
            <div className="field">
              <label style={{ display: 'inline-flex', alignItems: 'center' }}>Parent Nucleus{openParent}</label>
              <input
                ref={parentInputRef}
                role="combobox"
                aria-expanded={parentOpen}
                aria-controls="parent-nucleus-options"
                aria-autocomplete="list"
                placeholder="Search nuclei…"
                value={form.parentNucleus}
                onFocus={onParentFocus}
                onChange={e => onParentChange(e.target.value)}
                onBlur={onParentBlur}
                onKeyDown={e => { if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur(); }}
              />
              {parentOpen && <ParentOptions choices={parentChoices} query={parentQuery} current={form.parentNucleus} onPick={pickParent} />}
            </div>
          ) : (
            <Field label="Parent Nucleus" labelExtra={openParent} value={form.parentNucleus} readonly />
          )}
        </div>
        {/* Spec 2026-11-26 (nucleus members): a Neighborhood pocket's residents are placed, in SRP,
            at its parent's neighbourhood until the pocket itself is sent to SRP. */}
        {form.parentNucleus && detail.srp.isHome && !detail.srp.inSrp && (
          <p style={{ fontSize: 12, color: '#718096', margin: '4px 0 0' }}>
            Until this nucleus is in SRP, its residents count toward its parent&apos;s neighbourhood in SRP.
          </p>
        )}
        {membersIn && createPortal(
          <div onClick={() => setMembersIn(null)} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.3)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 16 }}>
            <div
              role="dialog" aria-modal="true" aria-labelledby="members-in-text"
              onClick={e => e.stopPropagation()}
              style={{ background: 'white', borderRadius: 8, padding: 16, width: '100%', maxWidth: 360, display: 'flex', flexDirection: 'column', gap: 10 }}
            >
              <p id="members-in-text" style={{ margin: 0, fontSize: 14, color: '#2d3748' }}>{membersIn.text}</p>
              <button type="button" onClick={() => void membersOnTypeChange('MOVE_IN')} style={{ textAlign: 'left', padding: '8px 12px', borderRadius: 6, border: '1px solid #3182ce', background: '#3182ce', color: 'white', cursor: 'pointer' }}>
                <div style={{ fontWeight: 600 }}>Move them in</div>
                <div style={{ fontSize: 12 }}>each becomes a resident here; SRP is updated, and anyone SRP refuses goes back to where SRP has them</div>
              </button>
              <button type="button" onClick={() => void membersOnTypeChange('END')} style={{ textAlign: 'left', padding: '8px 12px', borderRadius: 6, border: '1px solid #cbd5e0', background: 'white', color: '#2d3748', cursor: 'pointer' }}>
                <div style={{ fontWeight: 600 }}>End their memberships</div>
                <div style={{ fontSize: 12, color: '#718096' }}>nobody moves</div>
              </button>
              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button type="button" onClick={() => setMembersIn(null)} style={{ padding: '6px 12px', borderRadius: 6, border: '1px solid #cbd5e0', background: 'white', color: '#4a5568', cursor: 'pointer' }}>Cancel</button>
              </div>
            </div>
          </div>,
          document.body,
        )}
        {/* Confirmed with cluster-notebook 2026-11-16: moving a home nucleus is refused (SRP_IS_NEIGHBOURHOOD). */}
        {srpState === 'IN_SRP' && permissions.canChangeIdentity && (
          <p style={{ fontSize: 12, color: '#718096', margin: '4px 0 0' }}>
            {controls.place === 'locality' ? 'Locality' : 'Location'} and Type can&apos;t be changed while this nucleus is in SRP.
          </p>
        )}
        {srpMessage && <p style={{ fontSize: 12, color: '#c53030', margin: '4px 0 0' }}>{srpMessage}</p>}
        {srpOutOfStep && <p style={{ fontSize: 12, color: '#718096', margin: '4px 0 0' }}>{srpOutOfStep}</p>}
        {pushMode && (
          <div style={{ marginTop: 6 }}>
            <button type="button" disabled={pushing} style={{ padding: '6px 12px', borderRadius: 6, border: '1px solid #3182ce', background: '#3182ce', color: 'white', fontSize: 13, cursor: pushing ? 'default' : 'pointer', opacity: pushing ? 0.6 : 1 }} onClick={pushToSrp}>
              {pushing ? 'Sending…' : 'Push to SRP'}
            </button>
          </div>
        )}
      </div>}
    </div>
  );
}
