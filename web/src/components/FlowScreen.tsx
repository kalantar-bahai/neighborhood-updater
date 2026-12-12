'use client';

import type { ReactNode } from 'react';
import AppHeader from './AppHeader';

interface Props {
  title: string;
  // "Step 2 of 3"; left out for a one-screen flow.
  step?: { at: number; of: number };
  // ← Back: the previous step, or out of the flow on the first.
  onBack: () => void;
  backLabel?: string;
  children: ReactNode;
  // Left out where the screen's own content acts (a search that adds on a tap); ← Back leaves it.
  primary?: { label: string; onClick: () => void; disabled?: boolean; danger?: boolean };
  secondary?: { label: string; onClick: () => void; disabled?: boolean };
  error?: string;
  // Something has been entered or chosen: leaving by the header's buttons asks first (as Modal's dirty).
  dirty?: boolean;
}

const BTN: React.CSSProperties = {
  width: '100%', minHeight: 48, borderRadius: 8, fontSize: 15, fontWeight: 600, cursor: 'pointer', border: 'none',
};

// One screen of a guided change (#259): a full page, not a popup, so the phone keyboard never hides the form. The
// header matches the other pages (← Back, title, a step count), and the primary action sits under the content.
// The header's stay: true to stay. Asks only when something has been entered (coordinator, after #402).
export function leaveGuard(dirty: boolean, ask: (q: string) => boolean = q => window.confirm(q)) {
  return () => dirty && !ask('Discard your changes?');
}

export default function FlowScreen({ title, step, onBack, backLabel = 'Back', children, primary, secondary, error, dirty = false }: Props) {
  return (
    <>
      {/* Leaving a change part way through asks first, once something has been entered. */}
      <AppHeader title={title} onBack={onBack} backLabel={backLabel} stay={leaveGuard(dirty)}>
        {step && <div className="meta">Step {step.at} of {step.of}</div>}
      </AppHeader>
      <div className="container">
        <div className="card"><div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {children}
          {error && <div role="alert" style={{ color: '#c53030', fontSize: 14 }}>{error}</div>}
          {primary && (
            <button type="button" onClick={primary.onClick} disabled={primary.disabled}
              style={{ ...BTN, background: primary.danger ? '#c53030' : '#2b6cb0', color: 'white', opacity: primary.disabled ? 0.6 : 1 }}>
              {primary.label}
            </button>
          )}
          {secondary && (
            <button type="button" onClick={secondary.onClick} disabled={secondary.disabled}
              style={{ ...BTN, fontWeight: 500, background: 'white', color: '#2a4365', border: '1px solid #cbd5e0' }}>
              {secondary.label}
            </button>
          )}
        </div></div>
      </div>
    </>
  );
}
