'use client';

import type { ReactNode } from 'react';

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
}

const BTN: React.CSSProperties = {
  width: '100%', minHeight: 48, borderRadius: 8, fontSize: 15, fontWeight: 600, cursor: 'pointer', border: 'none',
};

// One screen of a guided change (#259): a full page, not a popup, so the phone keyboard never hides the form. The
// header matches the other pages (← Back, title, a step count), and the primary action sits under the content.
export default function FlowScreen({ title, step, onBack, backLabel = 'Back', children, primary, secondary, error }: Props) {
  return (
    <>
      <div className="page-header">
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, flex: 1, minWidth: 0 }}>
          <button className="back-btn" onClick={onBack} style={{ minHeight: 44 }}>← {backLabel}</button>
          <div style={{ minWidth: 0 }}>
            <h1>{title}</h1>
            {step && <div className="meta">Step {step.at} of {step.of}</div>}
          </div>
        </div>
      </div>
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
