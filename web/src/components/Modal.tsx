import type { CSSProperties, HTMLAttributes } from 'react';
import { createPortal } from 'react-dom';
import type { VisibleArea } from './useVisibleArea';

// The two popup layers: the form popups, and the lighter dialogs that sit above everything.
const BACKDROP: CSSProperties = { position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 };
const LIGHT_BACKDROP: CSSProperties = { position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.3)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 16 };

// Everything not listed here (style, role, aria-*, onSubmit, children) goes on the panel.
type Props = Omit<HTMLAttributes<HTMLElement>, 'onClick'> & {
  as?: 'div' | 'form';
  light?: boolean;
  // Render into document.body: cards clip with overflow hidden.
  portal?: boolean;
  onBackdropClick: () => void;
  // Given: Escape pressed inside the popup calls it.
  onEscape?: () => void;
  // Given: the backdrop covers only this part of the screen (useVisibleArea), so a phone keyboard doesn't hide the
  // panel's bottom.
  area?: VisibleArea;
};

// A popup: a full-screen backdrop and a centred panel. A click on the panel never reaches the backdrop.
export default function Modal({ as: Panel = 'div', light, portal, onBackdropClick, onEscape, area, ...panel }: Props) {
  const base = light ? LIGHT_BACKDROP : BACKDROP;
  const popup = (
    <div
      onClick={onBackdropClick}
      onKeyDown={onEscape && (e => { if (e.key === 'Escape') onEscape(); })}
      style={area ? { ...base, inset: 'auto', left: 0, right: 0, top: area.top, height: area.height } : base}
    >
      <Panel {...panel} onClick={e => e.stopPropagation()} />
    </div>
  );
  return portal ? createPortal(popup, document.body) : popup;
}
