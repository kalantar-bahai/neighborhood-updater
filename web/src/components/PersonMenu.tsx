'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { menuPlacement } from '@/lib/personActions';
import { pushEscape } from '@kalantar-bahai/activity-ui';

// The "⋯" on a person (Q191): words, one per row. A portal, since cards clip overflow. Keyboard: it opens on the first
// item; arrows move, Enter picks, Tab or Escape closes. Escape closes only the menu (Modal's stack), not the dialog under it.
// trigger: another button for the same menu (Home's "+ Add", coordinator 2026-12-12); the "⋯" by default.
export function PersonMenu({ items, onPick, trigger }: {
  items: { key: string; label: string }[]; onPick: (key: string) => void;
  trigger?: { content: React.ReactNode; label: string; style: React.CSSProperties };
}) {
  const [at, setAt] = useState<({ right: number } & ({ top: number; maxHeight?: number } | { bottom: number })) | null>(null);
  const button = useRef<HTMLButtonElement | null>(null);
  const list = useRef<HTMLDivElement | null>(null);
  const open = at !== null;

  function show() {
    const r = button.current?.getBoundingClientRect();
    // Below, or above when there's no room below, or scrolling when there's room for neither (menuPlacement).
    if (r) setAt({ ...menuPlacement(r, window.innerHeight, items.length), right: Math.max(8, window.innerWidth - r.right) });
  }
  function hide(refocus = true) {
    setAt(null);
    if (refocus) button.current?.focus();
  }
  useEffect(() => {
    if (!open) return;
    list.current?.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus();
    return pushEscape(() => hide());
  }, [open]);

  function onKeyDown(e: React.KeyboardEvent) {
    const all = [...(list.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? [])];
    const i = all.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      all[(i + (e.key === 'ArrowDown' ? 1 : all.length - 1)) % all.length]?.focus();
    } else if (e.key === 'Tab') {
      hide(false);
    }
  }

  if (items.length === 0) return null;
  return (
    <>
      {trigger ? (
        <button ref={button} type="button" aria-label={trigger.label} aria-haspopup="menu" aria-expanded={open}
          onClick={() => (open ? hide() : show())} style={trigger.style}>{trigger.content}</button>
      ) : (
        <button ref={button} type="button" aria-label="More" title="More" aria-haspopup="menu" aria-expanded={open}
          onClick={() => (open ? hide() : show())} style={{ ...ICON, marginLeft: 'auto', background: open ? '#ebf8ff' : 'white' }}>
          <span aria-hidden style={{ fontSize: 18, lineHeight: 1 }}>⋯</span>
        </button>
      )}
      {open && createPortal(
        <>
          <div onClick={() => hide()} style={{ position: 'fixed', inset: 0, zIndex: 1100 }} />
          <div ref={list} role="menu" onKeyDown={onKeyDown}
            style={{ position: 'fixed', ...at, overflowY: 'auto', zIndex: 1101, minWidth: 220, background: 'white', border: '1px solid #e2e8f0', borderRadius: 8, boxShadow: '0 6px 20px rgba(0,0,0,.15)', padding: '4px 0' }}>
            {items.map(it => (
              <button key={it.key} type="button" role="menuitem" onClick={() => { hide(false); onPick(it.key); }}
                style={{ display: 'block', width: '100%', textAlign: 'left', background: 'none', border: 'none', padding: '12px 14px', fontSize: 15, color: '#2d3748', cursor: 'pointer', minHeight: 44 }}>
                {it.label}
              </button>
            ))}
          </div>
        </>,
        document.body,
      )}
    </>
  );
}

export const ICON: React.CSSProperties = {
  width: 44, height: 44, borderRadius: 8, border: '1px solid #bee3f8', background: 'white', color: '#2b6cb0',
  display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', padding: 0, flexShrink: 0,
};

// Line icons in one style (coordinator: a drawn eye like the pencil, not an emoji).
const svg = { width: 20, height: 20, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true };
export const EyeIcon = () => <svg {...svg}><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></svg>;
export const PencilIcon = () => <svg {...svg}><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" /></svg>;
