import { describe, expect, test } from 'vitest';
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { IconButton, PersonIconRow } from './RowIcons';

const src = (f: string) => readFileSync(new URL(f, import.meta.url), 'utf8');
const card = src('./NotInSrpCard.tsx');

// Owner 2026-12-14: People not in SRP as a compact list, with search and icons, and everyone in it.
describe('People not in SRP', () => {
  test('the shared list parts, and the same rows and icons as Roles (same code)', () => {
    for (const part of ['<PeopleListBar', '<PeopleListScroll openKey={openId} openReady={opened.ready}>', '<PeopleListCount', '<PersonIconRow', '<IconButton', 'useOpenPerson(cluster']) expect(card, part).toContain(part);
    const roles = src('./RolesCard.tsx');
    for (const part of ['<PersonIconRow', '<IconButton', 'useOpenPerson(cluster']) expect(roles, part).toContain(part);
  });
  test('everyone, searched and sorted (no cap); By name or Newest first', () => {
    expect(card).toContain('findPeople(people, search, sort)');
    expect(card).not.toMatch(/SHOWN|slice\(0,/);
    expect(card).toContain("const SORTS = [{ key: 'name', label: 'By name' }, { key: 'newest', label: 'Newest first' }];");
  });
  test('Archive and Delete always in place; Delete off with the reason as its tooltip, and the reason in the opened person', () => {
    expect(card.indexOf('label={`Archive ${name}`}')).toBeLessThan(card.indexOf('label={`Delete ${name}`}'));
    expect(card).toContain("tip={p.deleteRefusal ? deleteRefusalText(p.deleteRefusal) : 'Delete'}");
    expect(card).toContain('{p.deleteRefusal && <div style={{ fontSize: 13, color: \'#718096\' }}>{deleteRefusalText(p.deleteRefusal)}</div>}');
    expect(card).toContain('opened.panel(about(p), statusDot(p))');
  });
  test('the confirm steps are kept: Delete asks inline, Archive uses ArchiveConfirm', () => {
    expect(card).toContain('deletePersonConfirm(name)');
    expect(card).toContain('<ArchiveConfirm compact individualId={id}');
  });
  test('closed at first', () => expect(card).toMatch(/const \[open, setOpen\] = useState\(false\);/));
});

describe('the shared row and icon', () => {
  test('an icon that is off says why on hover, and is named for a screen reader', () => {
    const h = renderToStaticMarkup(<IconButton icon={<svg />} label="Delete Ana Example" tip="Can't delete: SRP has this person." enabled={false} onClick={() => {}} />);
    expect(h).toContain('disabled=""');
    expect(h).toContain('aria-label="Delete Ana Example"');
    expect(h).toContain('title="Can&#x27;t delete: SRP has this person."');
  });
  test('a row: the name (which opens them), the grey place after it, then the icons', () => {
    const h = renderToStaticMarkup(<PersonIconRow name="Ana Example" after="Maple Court" icons={<button>X</button>} onOpen={() => {}} />);
    expect(h.indexOf('Ana Example')).toBeLessThan(h.indexOf('Maple Court'));
    expect(h.indexOf('Maple Court')).toBeLessThan(h.indexOf('>X<'));
  });
});

// Part 2 (owner 2026-12-14; cluster-notebook #478): Push to SRP (named so since #674, owner 2026-12-31).
describe('People not in SRP: Push to SRP', () => {
  test('a third icon, first in the row, tappable even when they can\'t be sent yet (the tap says why)', () => {
    const at = ['label={`Push ${name} to SRP`}', 'label={`Archive ${name}`}', 'label={`Delete ${name}`}'].map(t => card.indexOf(t));
    expect(at.every(i => i >= 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    expect(card).toContain('tip="Push to SRP" enabled={!deleting && sending !== id}');
  });
  test('the tap opens the step under the row; the opened person shows the request', () => {
    expect(card).toContain('{sending === id && <SrpSendPanel cluster={cluster} individualId={id} mode="step"');
    expect(card).toContain('<SrpSendPanel cluster={cluster} individualId={p.individual.id} mode="state"');
  });
  test('one person read on the tap (never on the list); details missing open the editor on just those fields', () => {
    const panel = src('./SrpSendPanel.tsx');
    expect(panel).toContain('/api/admin/srp-send?cluster=');
    expect(panel).toContain('needs={fixing.needs}');
    expect(panel).toContain('const d = await fetchDetails(null, who.id);');
    expect(panel).toContain('onSaved={() => { setFixing(null); reread(); onChanged(); }}');
    expect(panel).toContain('<PersonPopup person={{ id: looking.id');
    expect(src('../../lib/clusterNotebook/admin.ts')).not.toContain('srpSendBlockers');
  });
  // Found in the browser: a refused send (NOT_YET_AVAILABLE) was cleared by the read that follows it.
  test("a refusal stays on screen through the read that follows it", () => {
    const panel = src('./SrpSendPanel.tsx');
    expect(panel).toContain('setRefused(error);');
    expect(panel).toContain("{(refused || error) && <div role=\"alert\"");
  });
  // Review of #454 (coordinator 2026-12-14).
  test('small buttons and an × instead of Close; the confirms too', () => {
    const panel = src('./SrpSendPanel.tsx');
    expect(panel).not.toMatch(/ROW_BTN|>Close</);
    expect(panel).toContain('aria-label="Close" title="Close" onClick={onClose} style={CLOSE_X}>×</button>');
    expect(card).toContain("style={SMALL_ACTION}>Cancel</button>");
    expect(src('./ArchiveConfirm.tsx')).toContain("style={compact ? SMALL_ACTION : ROW_BTN}>Cancel</button>");
  });
  test('settling: what to do first, then asked once more', () => {
    const panel = src('./SrpSendPanel.tsx');
    expect(panel).toContain('onClick={() => setSettling(x.individual.id)} style={SMALL_ACTION}>Not in SRP…</button>');
    expect(panel).toContain("onClick={() => { setSettling(null); void act('settle', x.individual.id); }}");
    expect(panel.indexOf('{words.hint}')).toBeGreaterThan(0);
    expect(panel.indexOf('{words.ask}')).toBeGreaterThan(0);
  });
  test('on its way: read again every few seconds until it finishes or closes; then the list, and who was added', () => {
    const panel = src('./SrpSendPanel.tsx');
    expect(panel).toContain('const t = setTimeout(() => setReads(n => n + 1), wait);');
    expect(panel).toContain('return () => clearTimeout(t);');
    expect(panel).toContain('const wait = readAgainIn(person?.srpSend ?? null);');
    expect(panel).toContain('if (wasGoing.current && !going) { if (send) onFinished?.(send); onChanged(); }');
    // Still on its way, but it moved on (e.g. to an unknown outcome): the list's dot follows.
    expect(panel).toContain('else if (send?.status !== lastStatus.current) onChanged();');
    expect(card).toContain('const finished = (send: SrpPersonSend) => { const n = addedNote(send); if (n) setAdded(n); };');
    expect(card).toContain('{added.text}');
    expect(card).toContain('onClick={() => setLooking(m.person)}');
  });
  // Coordinator 2026-12-17: the raw text of a refusal, small and grey, only in the opened person's SRP section.
  test("a refusal's raw text only in the opened person's SRP section", () => {
    const panel = src('./SrpSendPanel.tsx');
    expect(panel).toContain("{mode === 'state' && raw && <span style={RAW}>{raw}</span>}");
    expect(panel).toContain("const RAW: React.CSSProperties = { fontSize: 11, color: '#718096'");
  });
  test('a duplicate: merge instead', () => {
    expect(src('./SrpSendPanel.tsx')).toContain('If this is the same person, merge them instead.');
  });
  test('a send that has finished by the first read still says who was added', () => {
    expect(src('./SrpSendPanel.tsx')).toContain("if (!error && action === 'send') wasGoing.current = true;");
  });
  // Owner 2026-12-14: "we have green/red and yellow indicators. we don't need additional text."
  test('the opened person has no SRP status line; the header shows the row\'s own dot, yellow included', () => {
    const about = card.slice(card.indexOf('const about = (p: AdminPerson) => {'), card.indexOf('const row = (p: AdminPerson) => {'));
    expect(about).not.toContain('srpStatusLabel');
    expect(card).toContain('opened.panel(about(p), statusDot(p))');
    expect(src('./useOpenPerson.tsx')).toContain('dot={dot}');
    expect(src('./AdminPersonPanel.tsx')).toContain('dot={dot}');
    expect(src('../PersonView.tsx')).toContain('dot={dot}');
  });
});


// #674 (owner 2026-12-31): "Push to SRP", never "Add to SRP", on the card; "Sending…" stays.
test('the confirm button reads Push to SRP', () => {
  const panel = readFileSync(new URL('./SrpSendPanel.tsx', import.meta.url), 'utf8');
  expect(panel).toContain("{busy ? 'Sending…' : 'Push to SRP'}");
  expect(panel + card).not.toContain("'Add to SRP'");
});
