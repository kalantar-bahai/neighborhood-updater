import { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { namedToShow } from '@/lib/people';
import { IcoInfo, IcoList } from './icons';
import { isValidInt } from './shared';
import type { SourceNote } from '@/lib/sourceNote';

export function Field({ label, value, onChange, onBlur, readonly, type, integer, onLabelClick, info, labelExtra, named, note }: {
  // note: a small grey line under the input, with its full text on hover (e.g. where the population came from).
  note?: SourceNote | null;
  // named: people named in this figure's role list, shown after the number as "(4)" (owner, 2026-11-19).
  named?: number;
  label: string; labelExtra?: React.ReactNode; value: string; onChange?: (v: string) => void; onBlur?: () => void; readonly?: boolean; type?: string; integer?: boolean;
  onLabelClick?: () => void; info?: string;
}) {
  const hasError = integer && !readonly && !isValidInt(value);
  const shownNamed = namedToShow(value || '', named);
  const cls = [readonly ? 'ro' : '', hasError ? 'error' : ''].filter(Boolean).join(' ');
  return (
    <div className="field">
      {onLabelClick
        ? (
          // info sits OUTSIDE both clickable spans entirely (a true sibling of each,
          // never a descendant) -- not just stopPropagation-guarded. Nesting it inside
          // an element with its own onClick was still the wrong structure even with a
          // correctly-sized hit area: the user could reproducibly open both the info
          // popover and the names-list modal from a single tap on the list icon. Split
          // into two independently-clickable spans (name, then icon) so info can sit
          // between them -- left of the list icon, still right next to the name.
          <label style={{ display: 'inline-flex', alignItems: 'center', alignSelf: 'flex-start', gap: 4 }}>
            <span onClick={e => { lastLabelClickTime = e.timeStamp; onLabelClick(); }} style={{ cursor: 'pointer', textDecoration: 'underline' }}>{label}</span>
            {info && <InfoTip text={info} />}
            <span onClick={e => { lastLabelClickTime = e.timeStamp; onLabelClick(); }} style={{ cursor: 'pointer', display: 'inline-flex', alignItems: 'center' }}><IcoList /></span>
          </label>
        )
        : <label style={{ display: 'inline-flex', alignItems: 'center' }}>{label}{labelExtra}{info && <InfoTip text={info} />}</label>
      }
      <div style={{ position: 'relative' }}>
        <input
          type={type || 'text'}
          value={value || ''}
          readOnly={readonly}
          className={cls || undefined}
          onChange={e => onChange?.(e.target.value)}
          onBlur={onBlur}
          onKeyDown={onBlur ? (e => { if (e.key === 'Enter') e.currentTarget.blur(); }) : undefined}
        />
        {shownNamed !== undefined && (
          // Sits just after the typed number: 11px is the input's border plus padding, and digits are about 1ch wide.
          <span title={`${shownNamed} in the People list`} style={{ position: 'absolute', left: `calc(11px + ${(value || '').length}ch + 4px)`, top: '50%', transform: 'translateY(-50%)', fontSize: 13, color: '#718096', pointerEvents: 'none' }}>
            ({shownNamed})
          </span>
        )}
      </div>
      <SourceNoteLine note={note} />
    </div>
  );
}

// Where an imported figure came from (lib/sourceNote), small and grey under it; info adds a tap-to-show legend.
export function SourceNoteLine({ note, info }: { note: SourceNote | null | undefined; info?: string }) {
  if (!note) return null;
  return (
    <span className="field-note">
      <span title={note.title}>{note.text}</span>
      {info && <InfoTip text={info} />}
    </span>
  );
}

export function SelectField({ label, labelExtra, value, options, onChange, optionLabel }: {
  label: string; labelExtra?: React.ReactNode; value: string; options: string[]; onChange: (v: string) => void;
  optionLabel?: (o: string) => string;
}) {
  return (
    <div className="field">
      <label style={{ display: 'inline-flex', alignItems: 'center' }}>{label}{labelExtra}</label>
      <select value={value || ''} onChange={e => onChange(e.target.value)}>
        {options.map(o => <option key={o} value={o}>{optionLabel ? optionLabel(o) : o || '—'}</option>)}
      </select>
    </div>
  );
}

// A short "what does this field mean" note, tucked behind a tappable (i) icon so it
// costs no space until touched -- works on mobile (no hover needed), and the text can
// run long without disturbing the surrounding layout.
interface InfoTipPos { top?: number; bottom?: number; left: number; width: number }

// Guards against a confirmed spurious replay: clicking a field's clickable label (the
// name text or its list icon, opening a worker-list modal) is sometimes followed, ~30-40ms
// later, by a SECOND synthetic click event whose target is a nearby InfoTip button and
// whose clientX/clientY are copied verbatim from the ORIGINAL click -- even though those
// coordinates don't fall within the button's own actual bounding box. Diagnosed live with
// the user (2026-09-15): confirmed via getBoundingClientRect() logging that the two events
// share identical coordinates while the button's real rect doesn't contain them, ruling out
// a genuine second tap or a real hit-test. Root mechanism (React event replay vs. a
// touch/browser ghost-click) unconfirmed; this timestamp guard sidesteps it regardless.
let lastLabelClickTime = 0;

export function InfoTip({ text }: { text: string }) {
  const [pos, setPos] = useState<InfoTipPos | null>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const open = pos !== null;

  // Dismiss on outside pointerdown (not a full-screen overlay <div>'s onClick) --
  // a covering overlay that removes itself in its own click handler causes a real bug
  // on touch devices: the tap that closes it can "click through" to whatever element is
  // newly exposed underneath once the overlay's gone (reported by the user: tapping the
  // info icon again to close it was also opening the names-list modal beneath it, since
  // the overlay had been covering that same spot). A pointerdown listener on the
  // document, fired before any click is dispatched, has nothing to click through.
  useEffect(() => {
    if (!open) return;
    function handlePointerDown(e: PointerEvent) {
      const target = e.target as Node;
      if (btnRef.current?.contains(target)) return; // the button's own onClick handles this tap
      if (popoverRef.current?.contains(target)) return; // tapping the popover itself shouldn't close it
      setPos(null);
    }
    document.addEventListener('pointerdown', handlePointerDown, true);
    const close = () => setPos(null);
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown, true);
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
    };
  }, [open]);

  function toggle(e: React.MouseEvent) {
    e.stopPropagation();
    // See lastLabelClickTime's own comment -- a confirmed spurious replay click follows
    // a real label click by ~30-40ms with copied coordinates. Anything this close is
    // almost certainly that, not a genuine tap on this button.
    if (e.timeStamp - lastLabelClickTime < 200) return;
    if (open) { setPos(null); return; }
    const rect = btnRef.current?.getBoundingClientRect();
    if (!rect) return;
    const width = Math.min(240, window.innerWidth - 16);
    const left = Math.min(Math.max(8, rect.left), window.innerWidth - width - 8);
    const spaceBelow = window.innerHeight - rect.bottom;
    // Flip above the icon when there's not enough room below -- a rough threshold
    // (long text wraps to several lines within this width), not an exact measurement.
    if (spaceBelow < 160) {
      setPos({ bottom: window.innerHeight - rect.top + 4, left, width });
    } else {
      setPos({ top: rect.bottom + 4, left, width });
    }
  }

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        onClick={toggle}
        aria-label="Field description"
        aria-expanded={open}
        // Explicit, fixed box (not left to default flex sizing) -- pins the clickable
        // area to exactly the icon + its padding, so it can't end up wider than it
        // looks the way the label itself once did (see the align-self: flex-start fix).
        style={{
          background: 'none', border: 'none', cursor: 'pointer', color: '#a0aec0',
          display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
          width: 16, height: 16, padding: 0, marginLeft: 4, flex: '0 0 auto',
        }}
      >
        <IcoInfo />
      </button>
      {/* Rendered into document.body, not in place -- a card's `overflow: hidden` (needed
          to clip the header's rounded corners) would otherwise cut this off whenever it'd
          extend past the card's edge, which the long definitions here often do. */}
      {open && pos && createPortal(
        <div
          ref={popoverRef}
          onClick={e => e.stopPropagation()}
          style={{
            position: 'fixed', left: pos.left, width: pos.width,
            ...(pos.top !== undefined ? { top: pos.top } : { bottom: pos.bottom }),
            background: '#2d3748', color: 'white', fontSize: 12, lineHeight: 1.4,
            // Reset the label's uppercase/bold/letter-spacing styling -- this would
            // otherwise inherit it from the <label> it's triggered from.
            fontWeight: 400, textTransform: 'none', letterSpacing: 'normal',
            padding: '8px 10px', borderRadius: 6,
            boxShadow: '0 4px 12px rgba(0,0,0,0.25)', zIndex: 200,
          }}
        >
          {text}
        </div>,
        document.body
      )}
    </>
  );
}
