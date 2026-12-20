import type { SrpAction } from '@/lib/clusterNotebook';
import { nucleusSrpDot, srpBadge, type SrpState } from '@/lib/srp';

// Experiment (2026-11-18): a small coloured dot beside the Location label, as a
// lighter alternative to the SRP status tag. Hover/long-press shows the words.
const DOT = { green: '#38a169', amber: '#d69e2e', red: '#e53e3e', grey: '#a0aec0' } as const;

// A person's dot on the People card: green if SRP has them, red if they exist only in Nucleus Assistant.
// Red means not linked to SRP, not proof SRP lacks them (cluster-notebook 2026-11-19).
export function PersonSrpDot({ inSrp }: { inSrp: boolean }) {
  const label = inSrp ? 'In SRP' : 'Not linked to SRP (only in Nucleus Assistant)';
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      style={{ display: 'inline-block', width: 7, height: 7, borderRadius: '50%', background: inSrp ? DOT.green : DOT.red, marginLeft: 4, verticalAlign: 'middle', flexShrink: 0 }}
    />
  );
}

export function SrpDot({ state, action }: { state: SrpState | null; action?: SrpAction['action'] }) {
  return <ColorDot dot={state ? srpBadge(state, action) : null} />;
}

// A nucleus's dot on the Home list, right after its name (#292).
export function NucleusSrpDot({ state, action, srpChanged }: { state: SrpState | null; action: SrpAction['action'] | null; srpChanged: boolean }) {
  return <ColorDot dot={nucleusSrpDot(state, action, srpChanged)} />;
}

// Any SRP dot from its colour and words, e.g. beside a place's Identity fields (#532).
export function ColorDot({ dot }: { dot: { label: string; color: keyof typeof DOT } | null }) {
  if (!dot) return null;
  const { label, color } = dot;
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      style={{ display: 'inline-block', width: 8, height: 8, borderRadius: '50%', background: DOT[color], marginLeft: 6, verticalAlign: 'middle', flexShrink: 0 }}
    />
  );
}

// The admin People not in SRP list's dot (#290, owner's Q87): the People card's colours plus yellow for someone a
// change will (or may already) add to SRP. `label` is the words behind it (srpStatusLabel).
export function PersonStatusDot({ status, label }: { status: 'IN_SRP' | 'SCHEDULED' | 'NOT_GOING'; label: string }) {
  const color = status === 'IN_SRP' ? DOT.green : status === 'SCHEDULED' ? DOT.amber : DOT.red;
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      style={{ display: 'inline-block', width: 7, height: 7, borderRadius: '50%', background: color, marginLeft: 4, verticalAlign: 'middle', flexShrink: 0 }}
    />
  );
}
