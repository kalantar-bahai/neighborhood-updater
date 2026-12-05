import type { ReactNode } from 'react';
import type { PermissionSet } from '@/lib/access';
import type { NamedCounts } from '@/lib/clusterNotebook';
import { Field, SourceNoteLine } from './fields';
import { MAKEUP_LEGEND, type SourceNote } from '@/lib/sourceNote';
import type { CommitField, EstimateKey, FormState, SetField, SetOpen } from './shared';
import CollapsibleCard from '../CollapsibleCard';

// Overview (formerly "Workers & Prevalence"). Restructured 2026-10-07: all
// nine fields are now independently editable, hand-entered estimates
// synced both ways with SRP -- confirmed with cluster-notebook directly.
// Previously Participating/In Educational Activity/Facilitating Educational
// Activity were computed from the Activities card's totals, and Promoting/
// Helping Others/Accompanying were read off our own role-assignment lists
// (promoter/protagonist/accompanier workers) -- both approaches are gone
// now, deliberately: SRP itself only stores numbers, never names, so a
// count derived from our own lists could never round-trip with it. The role
// lists themselves are untouched and still reachable via each field's
// clickable label (for naming specific individuals) -- that's now fully
// decoupled from the number shown, which the user enters directly instead.
// Total Population is the first of the nine.
export default function OverviewCard({ overviewOpen, setOverviewOpen, groupNoteLine, form, figure, totals, totalsNote, onReadOnlyTap, set, commitField, canWrite: canWriteOwn, nc, permissions, setShowPromotersModal, setShowProtagonistsModal, setShowAccompaniersModal, populationNote, makeupNote }: {
  // Where an imported Total Population (#307) or Makeup of Population came from; null hides it.
  populationNote: SourceNote | null;
  makeupNote: SourceNote | null;
  overviewOpen: boolean;
  setOverviewOpen: SetOpen;
  groupNoteLine: ReactNode;
  form: FormState;
  // The nine figures as shown: the group's totals in "including" on a parent page (totals true: read only, with
  // totalsNote, and a tap says how to change them; #193), this nucleus's own otherwise.
  figure: (key: EstimateKey) => string;
  totals: boolean;
  totalsNote: ReactNode;
  onReadOnlyTap: () => void;
  set: SetField;
  commitField: CommitField;
  canWrite: boolean;
  nc: (key: Exclude<keyof NamedCounts, 'nucleiCounted'>) => number | undefined;
  permissions: PermissionSet;
  setShowPromotersModal: (show: boolean) => void;
  setShowProtagonistsModal: (show: boolean) => void;
  setShowAccompaniersModal: (show: boolean) => void;
}) {
  const canWrite = canWriteOwn && !totals;
  return (
    <CollapsibleCard
      title="Overview"
      open={overviewOpen}
      onToggle={() => setOverviewOpen(o => !o)}
    >
      {totals ? totalsNote : null}
      {groupNoteLine}
      <div onClick={totals ? onReadOnlyTap : undefined}>
      <div className="field-grid-3">
        <Field label="Total Population" value={figure('totalPop')} onChange={v => set('totalPop', v)} onBlur={() => commitField('totalPop', 'Total Population', true)} readonly={!canWrite} integer note={populationNote} />
        <Field
          label="In Conversation"
          value={figure('inConversation')} onChange={v => set('inConversation', v)} onBlur={() => commitField('inConversation', 'In Conversation', true)} readonly={!canWrite} integer named={nc('inConversation')}
          info="Estimated number of individuals with whom there is some contact or conversation in the neighborhood, but who do not yet participate regularly in activities or collective spaces."
        />
        <Field
          label="Participating"
          value={figure('inCommunityActivities')} onChange={v => set('inCommunityActivities', v)} onBlur={() => commitField('inCommunityActivities', 'Participating', true)} readonly={!canWrite} integer
          info="Estimated number of individuals who participate with some regularity in collective spaces in the neighborhood, such as devotional meetings, family groups, neighborhood gatherings, festivals, community gatherings, Bahá’í holy days, or neighborhood Feasts, and home visits."
        />
      </div>
      <div className="field-grid-3">
        {/* Promoting/Helping Others/Accompanying still open their role list on
            a label click (naming specific individuals), entirely independent
            of the number itself now -- see this card's own comment above. */}
        <Field
          label="Promoting"
          value={figure('protagonists')} onChange={v => set('protagonists', v)} onBlur={() => commitField('protagonists', 'Promoting', true)} readonly={!canWrite} integer named={nc('protagonists')}
          onLabelClick={permissions.canAssignRoles ? () => setShowPromotersModal(true) : undefined}
          info="Estimated number of individuals promoting various aspects of community life such as parents encouraging participation, junior youth bringing friends, or youth inviting peers. It also includes promoting collective spaces such as festivals, Summer of Service, family gatherings, and various logistical assistance such as providing food, giving rides, serving others, etc."
        />
        <Field
          label="Hosting Devotional Gatherings"
          value={figure('devotionalHosts')} onChange={v => set('devotionalHosts', v)} onBlur={() => commitField('devotionalHosts', 'Hosting Devotional Gatherings', true)} readonly={!canWrite} integer named={nc('devotionalHosts')}
          info="Estimated number of individuals who are sharing prayers with others, with family members, and inviting others to attend devotional meetings or gatherings. Examples include where prayers are shared in home visits, community gatherings, festivals, and educational activities."
        />
        <Field
          label="In Educational Activity"
          value={figure('inEducationalActivities')} onChange={v => set('inEducationalActivities', v)} onBlur={() => commitField('inEducationalActivities', 'In Educational Activity', true)} readonly={!canWrite} integer named={nc('inEducationalActivities')}
          info="Estimated number of children, junior youth, youth, and adults participating in educational activities in various modalities and forms: children’s classes, junior youth groups, and study circles."
        />
      </div>
      <div className="field-grid-3">
        <Field
          label="Facilitating Educational Activity"
          value={figure('educationalFacilitators')} onChange={v => set('educationalFacilitators', v)} onBlur={() => commitField('educationalFacilitators', 'Facilitating Educational Activity', true)} readonly={!canWrite} integer named={nc('educationalFacilitators')}
          info="Estimated number of individuals who facilitate or share the content of the institute’s educational programs, in various forms, approaches, methods, and modalities, to all ages in the neighborhood."
        />
        <Field
          label="Helping Others"
          value={figure('helpingOthers')} onChange={v => set('helpingOthers', v)} onBlur={() => commitField('helpingOthers', 'Helping Others', true)} readonly={!canWrite} integer named={nc('helpingOthers')}
          onLabelClick={permissions.canAssignRoles ? () => setShowProtagonistsModal(true) : undefined}
          info="Estimated number of individuals who assist others in taking initial steps in serving others. For example, one may walk with another to do home visits, to share a prayer, to learn a quotation, to introduce the institute’s programs, or other acts of service."
        />
        <Field
          label="Accompanying"
          value={figure('accompanying')} onChange={v => set('accompanying', v)} onBlur={() => commitField('accompanying', 'Accompanying', true)} readonly={!canWrite} integer named={nc('accompanying')}
          onLabelClick={permissions.canAssignRoles && permissions.assignableRoles.includes('accompanier') ? () => setShowAccompaniersModal(true) : undefined}
          info="Estimated number of individuals who have gained a measure of experience from the institute’s courses alongside acts of service, whose actions are motivated by a desire to see capacity develop in others and to foster friendships founded on cooperation and reciprocity."
        />
      </div>
      </div>
      {/* Moved here from the Families card, 2026-10-08. This nucleus's own text in both views: it isn't a total. */}
      <div className="field">
        <label>Makeup of Population</label>
        <textarea value={form.makeup || ''} onChange={e => set('makeup', e.target.value)} onBlur={() => commitField('makeup', 'Makeup of Population')} readOnly={!canWriteOwn} />
        {/* An imported makeup is census shorthand ("W 71% · B 14% · ..."), so its note carries the legend. */}
        <SourceNoteLine note={makeupNote} info={MAKEUP_LEGEND} />
      </div>
    </CollapsibleCard>
  );
}
