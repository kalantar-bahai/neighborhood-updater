import { useEffect, useRef, type CSSProperties, type HTMLAttributes } from 'react';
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
  // Unsaved changes: Escape and a backdrop click ask "Discard your changes?" first (closeGuard).
  dirty?: boolean;
  // Given: the backdrop covers only this part of the screen (useVisibleArea), so a phone keyboard doesn't hide the
  // panel's bottom.
  area?: VisibleArea;
};

// Escape closes only the top dialog, wherever the focus is (coordinator 2026-12-12). Each open dialog with onEscape
// joins a stack; one listener on the page calls the top one's handler and stops the key there, so a full-screen map or a
// popover under the dialog stays. A field inside a dialog that uses Escape itself (clearing a search) stops it first.
const escapeStack: { current: () => void }[] = [];
export function pushEscape(handler: () => void): () => void {
  const entry = { current: handler };
  escapeStack.push(entry);
  return () => { const i = escapeStack.indexOf(entry); if (i >= 0) escapeStack.splice(i, 1); };
}
export function onEscapeKey(e: { key: string; stopPropagation: () => void; stopImmediatePropagation?: () => void }) {
  if (e.key !== 'Escape' || escapeStack.length === 0) return;
  e.stopImmediatePropagation?.();
  e.stopPropagation();
  escapeStack[escapeStack.length - 1].current();
}
let listening = false;
function listen() {
  if (listening || typeof document === 'undefined') return;
  listening = true;
  document.addEventListener('keydown', onEscapeKey);
}

// Close, but with unsaved changes ask first. ask is window.confirm in the app.
export function closeGuard(close: () => void, dirty: boolean, ask: (q: string) => boolean = q => window.confirm(q)) {
  return () => { if (!dirty || ask('Discard your changes?')) close(); };
}

// A popup: a full-screen backdrop and a centred panel. A click on the panel never reaches the backdrop.
// On opening it takes the focus, unless something inside already has it (an autofocused field), so the keyboard is in
// the dialog. Escape works through the stack above, whatever has the focus.
export default function Modal({ as: Panel = 'div', light, portal, onBackdropClick, onEscape, dirty = false, area, ...panel }: Props) {
  const base = light ? LIGHT_BACKDROP : BACKDROP;
  const panelRef = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const el = panelRef.current;
    if (el && !el.contains(document.activeElement)) el.focus({ preventScroll: true });
  }, []);
  // The latest handler (it may close over new state), kept in the dialog's place on the stack while it is open.
  const onEscapeRef = useRef<(() => void) | null>(null);
  useEffect(() => { onEscapeRef.current = onEscape ? closeGuard(onEscape, dirty) : null; });
  const hasEscape = Boolean(onEscape);
  useEffect(() => {
    if (!hasEscape) return;
    listen();
    return pushEscape(() => onEscapeRef.current?.());
  }, [hasEscape]);
  const popup = (
    <div
      onClick={closeGuard(onBackdropClick, dirty)}
      style={area ? { ...base, inset: 'auto', left: 0, right: 0, top: area.top, height: area.height } : base}
    >
      <Panel {...panel} ref={(el: HTMLElement | null) => { panelRef.current = el; }} tabIndex={-1}
        style={{ outline: 'none', ...panel.style }} onClick={e => e.stopPropagation()} />
    </div>
  );
  return portal ? createPortal(popup, document.body) : popup;
}
