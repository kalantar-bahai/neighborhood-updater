import { Fragment, type ReactNode } from 'react';
import { ESTIMATE_LABELS } from '@/lib/ringFigures';
import type { EstimateKey, SetOpen } from './shared';
import CollapsibleCard from '../CollapsibleCard';

// The figures in order, with the owner's help texts.
const FIGURES: [EstimateKey, string?][] = [
  ['totalPop'],
  ['inConversation', 'Estimated number of individuals with whom there is some contact or conversation in the neighborhood, but who do not yet participate regularly in activities or collective spaces.'],
  ['inCommunityActivities', 'Estimated number of individuals who participate with some regularity in collective spaces in the neighborhood, such as devotional meetings, family groups, neighborhood gatherings, festivals, community gatherings, Bahá’í holy days, or neighborhood Feasts, and home visits.'],
  ['protagonists', 'Estimated number of individuals promoting various aspects of community life such as parents encouraging participation, junior youth bringing friends, or youth inviting peers. It also includes promoting collective spaces such as festivals, Summer of Service, family gatherings, and various logistical assistance such as providing food, giving rides, serving others, etc.'],
  ['devotionalHosts', 'Estimated number of individuals who are sharing prayers with others, with family members, and inviting others to attend devotional meetings or gatherings. Examples include where prayers are shared in home visits, community gatherings, festivals, and educational activities.'],
  ['inEducationalActivities', 'Estimated number of children, junior youth, youth, and adults participating in educational activities in various modalities and forms: children’s classes, junior youth groups, and study circles.'],
  ['educationalFacilitators', 'Estimated number of individuals who facilitate or share the content of the institute’s educational programs, in various forms, approaches, methods, and modalities, to all ages in the neighborhood.'],
  ['helpingOthers', 'Estimated number of individuals who assist others in taking initial steps in serving others. For example, one may walk with another to do home visits, to share a prayer, to learn a quotation, to introduce the institute’s programs, or other acts of service.'],
  ['accompanying', 'Estimated number of individuals who have gained a measure of experience from the institute’s courses alongside acts of service, whose actions are motivated by a desire to see capacity develop in others and to foster friendships founded on cooperation and reciprocity.'],
];

// Overview, on a nucleus's page and a place's (#518): the same figures, names and help. On a nucleus they are estimates
// entered by hand, synced with SRP and independent of the name lists (2026-10-07); on a place, counts of people on
// record, but for its Total Population. `figure` draws one, or null to leave it out.
export default function OverviewCard({ open, setOpen, note, figure, onTap, children }: {
  open: boolean;
  setOpen: SetOpen;
  note: ReactNode;
  figure: (key: EstimateKey, text: { label: string; info?: string }) => ReactNode;
  // A tap anywhere on the figures.
  onTap?: () => void;
  // After the figures.
  children?: ReactNode;
}) {
  return (
    <CollapsibleCard title="Overview" open={open} onToggle={() => setOpen(o => !o)}>
      {note}
      <div className="field-grid-3" onClick={onTap}>
        {FIGURES.map(([key, info]) => <Fragment key={key}>{figure(key, { label: ESTIMATE_LABELS[key], info })}</Fragment>)}
      </div>
      {children}
    </CollapsibleCard>
  );
}
