import type { PersonDetails } from '@/lib/clusterNotebook';
import { detailsView, initials, type DetailsView } from '@/lib/people';
import { PersonName } from './PersonName';

// Today's local date as YYYY-MM-DD, to compare with SRP's ISO dates.
export function localToday(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function personDetailsView(details: PersonDetails): DetailsView {
  return detailsView(details, localToday());
}

// Where a panel's SRP details stand. null shows nothing at all (the People card stays silent on a 404).
export type DetailsState = { status: 'loading' } | { status: 'error'; error: string } | { status: 'ready'; view: DetailsView } | null;

// One person, the same on the People card and the admin Roles card: a header (avatar, name, "Age 34 ·
// Registered", `action` on the right), their SRP details, then the caller's sections
// (`children`, each a .pd-section). With `onHeaderClick` the header sticks to the top of a scrolling list
// and a click on it closes the panel (owner, 2026-11-21).
// The name is PersonName (#371): its SRP dot and Archived tag, the same as in every list. inSrp is required, so no
// screen leaves the dot out; null only while it isn't known yet (a popup still loading). nameExtra is the screen's own.
// neighborhood: their home nucleus, under Address (Q191); none when they have no nucleus.
// dot: a screen's own status dot in place of the green or red one (Admin → People not in SRP: yellow while on its way).
// top: a section straight under the header, above anything that loads late (+ Add's ticks and button, #664).
export function PersonPanel({ name, inSrp, archived = false, neighborhood = null, nameExtra, details, action, onHeaderClick, children, dot, top }: {
  name: string; inSrp: boolean | null; archived?: boolean; neighborhood?: string | null; nameExtra?: React.ReactNode; details: DetailsState; action?: React.ReactNode; dot?: React.ReactNode;
  onHeaderClick?: () => void; children?: React.ReactNode; top?: React.ReactNode;
}) {
  const summary = details?.status === 'ready' ? details.view.summary : null;
  return (
    <div className="pd-panel">
      <div className={`pd-header${onHeaderClick ? ' pd-header-sticky' : ''}`} onClick={onHeaderClick}>
        <div className="pd-avatar" aria-hidden="true">{initials(name)}</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2, flexGrow: 1, minWidth: 0 }}>
          <div className="pd-name">{dot ? <>{name}{dot}</> : inSrp === null ? name : <PersonName name={name} inSrp={inSrp} archived={archived} />}{nameExtra}</div>
          {/* With a top section, the summary's line is kept from the start, so the header doesn't grow when it arrives. */}
          {(summary || top) && <div className="pd-summary">{summary ?? '\u00a0'}</div>}
        </div>
        {action}
      </div>
      {top}
      {details?.status === 'loading' && <div className="pd-muted">Loading…</div>}
      {details?.status === 'error' && <div style={{ fontSize: 13, color: '#c53030' }}>{details.error}</div>}
      {(details?.status === 'ready' || neighborhood) && <PersonDetailsBlock view={details?.status === 'ready' ? details.view : null} neighborhood={neighborhood} />}
      {children}
    </div>
  );
}

const CHECK_ICON = {
  ok: <path d="M5 12l5 5 9-10" />,
  danger: <><circle cx="12" cy="12" r="9" /><path d="M12 7v6M12 16.5v.5" /></>,
};

// A person's SRP details under the PersonPanel header: check pills, then contact (each phone and email its
// own tappable line).
function PersonDetailsBlock({ view, neighborhood }: { view: DetailsView | null; neighborhood: string | null }) {
  // Blank fields say it; no line for it (owner, 2026-12-01).
  if ((!view || view.empty) && !neighborhood) return null;
  const phones = view?.phones ?? [], emails = view?.emails ?? [], address = view?.address ?? null, checks = view?.checks ?? [];
  const hasContact = phones.length > 0 || emails.length > 0 || address !== null || neighborhood !== null;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {checks.length > 0 && (
        <div className="pd-pills">
          {checks.map(c => (
            <span key={c.text} className={`pd-pill ${c.tone}`}>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"
                strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{CHECK_ICON[c.tone]}</svg>
              {c.text}
            </span>
          ))}
        </div>
      )}
      {hasContact && (
        <dl className="pd-contact">
          {phones.length > 0 && (
            <>
              <dt>Phone</dt>
              <dd>{phones.map(p => <a key={p} href={`tel:${p.replace(/[^\d+]/g, '')}`}>{p}</a>)}</dd>
            </>
          )}
          {emails.length > 0 && (
            <>
              <dt>Email</dt>
              <dd>{emails.map(e => <a key={e} href={`mailto:${e}`}>{e}</a>)}</dd>
            </>
          )}
          {address && (
            <>
              <dt>Address</dt>
              <dd>{address}</dd>
            </>
          )}
          {neighborhood && (
            <>
              <dt>Neighborhood</dt>
              <dd>{neighborhood}</dd>
            </>
          )}
        </dl>
      )}
    </div>
  );
}
