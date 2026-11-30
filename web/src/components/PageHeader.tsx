'use client';

// The title row shared by the home page ("My Nuclei") and the Admin page, so both read as one app:
// the title on the left, then the page's own buttons (Home, + Add, Admin) and always My account and Sign out.
// A nucleus page uses the same buttons (HeaderActions) in its dark header, with Home.
const PRIMARY: React.CSSProperties = { fontSize: 12, color: '#2b6cb0', background: '#ebf4ff', border: '1px solid #bee3f8', borderRadius: 6, padding: '4px 10px', cursor: 'pointer', fontWeight: 600 };
const PLAIN: React.CSSProperties = { fontSize: 12, color: '#718096', background: 'none', border: '1px solid #cbd5e0', borderRadius: 6, padding: '4px 10px', cursor: 'pointer' };

export function HeaderButton({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return <button type="button" onClick={onClick} style={PRIMARY}>{children}</button>;
}

// Tone of the bar the buttons sit on: the light page title (Home, Admin) or the dark nucleus page header.
const ON_DARK_PRIMARY: React.CSSProperties = { ...PRIMARY, color: '#2c5282', background: 'white', border: '1px solid white' };
const ON_DARK_PLAIN: React.CSSProperties = { ...PLAIN, color: 'white', border: '1px solid rgba(255,255,255,0.5)' };

// The header's buttons: the page's own (`children`), then always My account and Sign out. `stay` runs before
// leaving the page and returns true to stay (a nucleus page with a save still running asks first).
export function HeaderActions({ children, dark = false, stay }: { children?: React.ReactNode; dark?: boolean; stay?: () => boolean }) {
  const go = (href: string) => { if (stay?.()) return; window.location.href = href; };
  const plain = dark ? ON_DARK_PLAIN : PLAIN;
  return (
    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
      {children}
      <button type="button" onClick={() => go('/account')} style={plain}>My account</button>
      <button type="button" onClick={() => go('/signout')} style={plain}>Sign out</button>
    </div>
  );
}

// A page button in the dark nucleus page header (Home).
export function DarkHeaderButton({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return <button type="button" onClick={onClick} style={ON_DARK_PRIMARY}>{children}</button>;
}

export default function PageHeader({ title, sub, children }: { title: string; sub?: string; children?: React.ReactNode }) {
  return (
    <>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', marginBottom: 4 }}>
        <div className="picker-title">{title}</div>
        <HeaderActions>{children}</HeaderActions>
      </div>
      {sub !== undefined && <div className="picker-sub">{sub}</div>}
    </>
  );
}
