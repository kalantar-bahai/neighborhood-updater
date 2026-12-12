'use client';

import { createContext, useContext } from 'react';

// The one header of every page (owner via coordinator, 2026-12-12): the nucleus's blue bar, as wide as the page's
// content column on a laptop and the full width on a phone; ← Back where there is one, the title with its lines, then
// the buttons in one order: Home, Admin, My account, Sign out. The page's own button is left out. Admin shows for
// exactly those who see it on Home (Administrators and CSOs: lookupIsAdmin), passed down by HeaderProvider.
export type HeaderPage = 'home' | 'admin' | 'account' | 'other';
type Button = 'Home' | 'Admin' | 'My account' | 'Sign out';

export function headerButtons(page: HeaderPage, isAdmin: boolean): Button[] {
  const all: [Button, boolean][] = [['Home', page !== 'home'], ['Admin', isAdmin && page !== 'admin'], ['My account', page !== 'account'], ['Sign out', true]];
  return all.filter(([, shown]) => shown).map(([b]) => b);
}

// What every header on a page shares: whether to show Admin, and Home without a page load inside the app.
const HeaderContext = createContext<{ isAdmin: boolean; onHome?: () => void }>({ isAdmin: false });
export function HeaderProvider({ isAdmin, onHome, children }: { isAdmin: boolean; onHome?: () => void; children: React.ReactNode }) {
  return <HeaderContext.Provider value={{ isAdmin, onHome }}>{children}</HeaderContext.Provider>;
}

const PRIMARY: React.CSSProperties = { fontSize: 12, color: '#2c5282', background: 'white', border: '1px solid white', borderRadius: 6, padding: '4px 10px', cursor: 'pointer', fontWeight: 600 };
const PLAIN: React.CSSProperties = { fontSize: 12, color: 'white', background: 'none', border: '1px solid rgba(255,255,255,0.5)', borderRadius: 6, padding: '4px 10px', cursor: 'pointer' };
const HREF: Record<Button, string> = { Home: '/', Admin: '/admin', 'My account': '/account', 'Sign out': '/signout' };

// stay: runs before leaving and returns true to stay (a
// nucleus page with unsaved changes asks first). children: the lines under the title.
export default function AppHeader({ title, page = 'other', onBack, backLabel = 'Back', stay, children }: {
  title: React.ReactNode; page?: HeaderPage; onBack?: () => void; backLabel?: string; stay?: () => boolean;
  children?: React.ReactNode;
}) {
  const { isAdmin, onHome } = useContext(HeaderContext);
  const go = (b: Button) => {
    if (stay?.()) return;
    if (b === 'Home' && onHome) onHome();
    else window.location.assign(HREF[b]);
  };
  return (
    <div className="app-header">
      {/* On a phone the buttons wrap onto their own line below the title rather than squeezing it. */}
      <div className="page-header" style={{ flexWrap: 'wrap', rowGap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, flex: '1 1 240px', minWidth: 0 }}>
          {onBack && <button type="button" className="back-btn" onClick={onBack} style={{ minHeight: 44 }}>← {backLabel}</button>}
          <div style={{ minWidth: 0 }}>
            <h1>{title}</h1>
            {children}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {headerButtons(page, isAdmin).map(b => (
            <button key={b} type="button" onClick={() => go(b)} style={b === 'Home' || b === 'Admin' ? PRIMARY : PLAIN}>{b}</button>
          ))}
        </div>
      </div>
    </div>
  );
}
