import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { Participation, PersonDetails } from '@/lib/clusterNotebook';
import { PersonView, personFromDetails, type PersonBasics } from './PersonView';

// The owner (#373): one person view on the People card, in the person popup (Home search, Tags to fix) and on the admin
// Roles card. Everything common is drawn from the person's own data; a screen passes only what is its own.
const entry: Participation = {
  activityId: 'a1', activityType: 'cc', heldAt: 'Maple Court', role: 'PARTICIPANT', studyItem: 'Grade 1', studyItemTitle: 'Grade 1',
  startDate: '2026-01-10', endDate: null, completed: false, current: true, studyItemShortName: 'G1', personCompleted: null,
  localityName: 'Testville', rostersReadAt: '2026-12-01T10:00:00Z',
};
const details = {
  individual: { id: 'p1', firstName: 'Ada', familyName: 'Example', middleNames: null, nickname: null, inSrp: true, place: null,
    placeSync: { status: 'pending', code: 'HOUSEHOLD_DIFFERS_IN_SRP' } },
  estimatedAge: 34, isRegistered: true, checks: null, phones: ['555-0100'], emails: [], address: '10 Example Lane',
  canEdit: true, archivedAt: null, participation: [entry],
} as unknown as PersonDetails;
// The People card has the person from its list row; the popup and Roles from their details. Same person, same data.
const fromRow: PersonBasics = { id: 'p1', name: 'Ada Example', inSrp: true, archived: false, placeSync: details.individual.placeSync, participation: [entry] };
const ready = { status: 'ready' as const, details };
const render = (person: PersonBasics, slots: Partial<React.ComponentProps<typeof PersonView>> = {}) =>
  renderToStaticMarkup(<PersonView person={person} details={ready} onEditDetails={() => {}} {...slots} />);

describe('PersonView (#373)', () => {
  test('the same person gives the same view, whether the screen had a list row or only their details', () => {
    expect(render(personFromDetails(details))).toBe(render(fromRow));
  });
  test('the common part: name with SRP dot, age and Registered, contact, held-move note, Edit details, ACTIVITIES', () => {
    const html = render(fromRow);
    expect(html).toContain('aria-label="In SRP"');
    expect(html).toContain('Age 34 · Registered');
    expect(html).toContain('555-0100');
    expect(html).toContain('SRP has a different household for them');
    expect(html).toContain('>Edit details</button>');
    expect(html).toContain('<div class="pd-section-label">Activities</div>');
  });
  test("a screen's own parts are added, never in place of the common ones", () => {
    const html = render(fromRow, { action: <button>Close</button>, buttons: <button>Open Maple Court</button>, children: <div>Roles here</div> });
    for (const own of ['>Close<', '>Open Maple Court<', 'Roles here']) expect(html).toContain(own);
    expect(html).toContain('>Edit details</button>');
    expect(html).toContain('pd-section-label">Activities');
  });
  test('Edit details only when the server says canEdit', () => {
    expect(render(fromRow, { details: { status: 'ready', details: { ...details, canEdit: false } } })).not.toContain('Edit details');
  });
  test('the People card, the popup and the Roles card all use it, and none draws a person panel of its own', () => {
    for (const file of ['./PeopleCard.tsx', './PersonPopup.tsx', './admin/RolesCard.tsx']) {
      const src = readFileSync(new URL(file, import.meta.url), 'utf8');
      expect(src, file).toContain('<PersonView');
      expect(src, file).not.toMatch(/<PersonPanel|<ActivitiesSection|PersonSrpDot|>Edit details</);
    }
  });
});
