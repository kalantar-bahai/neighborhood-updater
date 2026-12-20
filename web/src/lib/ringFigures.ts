import type { AlignedLabel } from '@/components/ConcentricRainbow';
import type { AlignedRingContent } from '@/components/detail/diagrams/AlignedConcentricDiagram';
import type { EstimateKey } from '@/components/detail/shared';

// The figures' names, on the Overview and where one is changed.
export const ESTIMATE_LABELS: Record<EstimateKey, string> = {
  totalPop: 'Total Population', inConversation: 'In Conversation', inCommunityActivities: 'Participating',
  protagonists: 'Promoting', devotionalHosts: 'Hosting Devotional Gatherings',
  inEducationalActivities: 'In Educational Activity', educationalFacilitators: 'Facilitating Educational Activity',
  helpingOthers: 'Helping Others', accompanying: 'Accompanying',
};

// Figures with a list of names behind them.
export type NamedKey = Exclude<EstimateKey, 'totalPop' | 'inCommunityActivities'>;
const isNamed = (key: EstimateKey): key is NamedKey => key !== 'totalPop' && key !== 'inCommunityActivities';

// What the three kinds of circle show, the same on a nucleus's page and on a place's (#494). A place's page has no
// Residing ring: its counts are of people on record, and the population is a figure of another kind.
export function ringFigures({ value, named, onClick, residing = true }: {
  value: (key: EstimateKey) => string;
  named?: (key: NamedKey) => number | undefined;
  onClick?: (key: EstimateKey) => (() => void) | undefined;
  residing?: boolean;
}): { diagramData: AlignedLabel[]; alignedRings: AlignedRingContent[]; alignedResiding: AlignedLabel | undefined; rainbowLabels: AlignedLabel[] } {
  const figure = (label: string, key: EstimateKey): AlignedLabel =>
    ({ label, value: value(key), named: isNamed(key) ? named?.(key) : undefined, onClick: onClick?.(key) });
  return {
    diagramData: [
      ...(residing ? [figure('Residing', 'totalPop')] : []),
      figure('Connected', 'inConversation'),
      figure('Participating', 'inCommunityActivities'),
      figure('Helping Others', 'helpingOthers'),
      figure('Accompanying', 'accompanying'),
    ],
    alignedResiding: residing ? figure('Residing', 'totalPop') : undefined,
    alignedRings: [
      { single: figure('In conversation', 'inConversation') },
      { right: figure('In core activity', 'inEducationalActivities'), left: figure('Participating', 'inCommunityActivities') },
      { right: figure('Facilitating', 'educationalFacilitators'), left: figure('Promoting', 'protagonists') },
      { right: figure('Accompanying', 'accompanying'), left: figure('Helping Others', 'helpingOthers') },
    ],
    // Innermost to outermost.
    rainbowLabels: [
      figure('Accompanying', 'accompanying'),
      figure('Helping Others', 'helpingOthers'),
      figure('Facilitating Ed. Act.', 'educationalFacilitators'),
      figure('Participating in Ed. Act.', 'inEducationalActivities'),
      figure('Hosting Devotional Meetings/Gatherings', 'devotionalHosts'),
      figure('Protagonists/Promoting', 'protagonists'),
      figure('Participating', 'inCommunityActivities'),
      figure('In Conversation', 'inConversation'),
      ...(residing ? [figure('Population/Residing', 'totalPop')] : []),
    ],
  };
}
