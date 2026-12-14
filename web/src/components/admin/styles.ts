// Styles shared by the admin cards. Key order is the order of the rendered style attribute.
import type { CSSProperties } from 'react';

const PLAIN: CSSProperties = { borderRadius: 6, cursor: 'pointer', border: '1px solid #cbd5e0', background: 'white', color: '#4a5568' };

// Buttons: the compact one (Roles, Hidden people); 44px tall (the invite form); 44px tall and wider, for
// row buttons that are easy to hit on a phone (Remove access, Log, People not in SRP); and the small "Change".
export const BTN: CSSProperties = { fontSize: 13, padding: '4px 10px', ...PLAIN };
export const TALL_BTN: CSSProperties = { fontSize: 13, padding: '4px 10px', minHeight: 44, ...PLAIN };
export const ROW_BTN: CSSProperties = { fontSize: 13, padding: '4px 12px', minHeight: 44, ...PLAIN };
export const SMALL_BTN: CSSProperties = { ...BTN, padding: '1px 6px', fontSize: 12 };

// Spread over a button for the main action.
export const BLUE: CSSProperties = { background: '#3182ce', color: 'white', border: '1px solid #3182ce' };

export const INPUT: CSSProperties = { width: '100%', boxSizing: 'border-box', fontSize: 16, padding: '6px 8px', border: '1px solid #a0aec0', borderRadius: 6 };
export const TAG: CSSProperties = { fontSize: 11, color: '#4a5568', background: '#edf2f7', borderRadius: 8, padding: '1px 6px', whiteSpace: 'nowrap' };

// Small buttons inside a row's step or confirm (People not in SRP; owner 2026-12-14: no giant buttons): one line, normal
// text, about 32px high. CLOSE_X: the small × at a panel's top right, in place of a Close button.
export const SMALL_ACTION: CSSProperties = { fontSize: 14, height: 32, padding: '0 10px', whiteSpace: 'nowrap', ...PLAIN };
export const SMALL_DANGER: CSSProperties = { ...SMALL_ACTION, background: '#c53030', color: 'white', border: '1px solid #c53030' };
export const CLOSE_X: CSSProperties = { position: 'absolute', top: 4, right: 4, width: 32, height: 32, border: 'none', background: 'none', color: '#718096', fontSize: 18, cursor: 'pointer', lineHeight: 1 };
