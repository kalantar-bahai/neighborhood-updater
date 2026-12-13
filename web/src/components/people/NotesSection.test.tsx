import { describe, expect, test } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { NotesList, NotesSection } from './NotesSection';

// Q194 (owner: yes, 2026-12-12): "▸ NOTES (14)" under ACTIVITIES, closed by default, "+" at the right where the server
// says the user may add; nothing at all with no notes and no right to add.
describe('NotesSection, closed', () => {
  const html = (count: number, canAdd: boolean) => renderToStaticMarkup(<NotesSection individualId="p1" nucleus={null} count={count} canAdd={canAdd} />);
  test('the line with its count, closed, and + when allowed', () => {
    const h = html(14, true);
    expect(h).toContain('aria-expanded="false"');
    expect(h).toContain('Notes');
    expect(h).toContain('(14)');
    expect(h).toContain('aria-label="Add a note"');
  });
  test('no + without the right; nothing with no notes and no right', () => {
    expect(html(3, false)).not.toContain('Add a note');
    expect(html(0, false)).toBe('');
    expect(html(0, true)).toContain('Add a note');
  });
});

describe('NotesList', () => {
  const by = { firstName: 'Ada', middleNames: null, familyName: 'Example', nickname: null, place: null, placeSync: null, inSrp: false };
  const notes = [
    { id: 'a', createdAt: '2026-12-12T15:00:00Z', text: 'Met at the devotional.\nWants to help with a class.', byApp: false, kind: null, canDelete: true, author: by, hasUserText: true },
    { id: 'b', createdAt: '2026-12-10T15:00:00Z', text: '<b>Moved</b> to Cedar Walk', byApp: true, kind: 'MOVED' as const, canDelete: false, author: by, hasUserText: false },
  ];
  const h = renderToStaticMarkup(<NotesList notes={notes as never} more today="2026-12-13" busy={false} onMore={() => {}} onDelete={() => {}} />);
  test('date and author, then the text as plain text with its line breaks', () => {
    expect(h).toContain('12 Dec · Ada Example');
    expect(h).toContain('Met at the devotional.\nWants to help with a class.');
    expect(h).toContain('white-space:pre-wrap');
    expect(h).toContain('&lt;b&gt;Moved&lt;/b&gt;');
    expect(h).not.toContain('<b>Moved');
  });
  test("the app's notes grey; Delete only where allowed; See more when there are more", () => {
    expect(h).toMatch(/data-by-app="true"[^>]*color:#718096/);
    // Quiet (coordinator after #408): a small grey icon, not a red word on every note.
    expect(h.match(/aria-label="Delete note"/g)?.length).toBe(1);
    expect(h).not.toContain('>Delete<');
    expect(h).not.toContain('#c53030');
    expect(h).toContain('>See more<');
  });
});
