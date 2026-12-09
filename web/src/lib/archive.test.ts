import { describe, test, expect } from 'vitest';
import { ARCHIVE_MESSAGES, archiveConfirm, archiveDoneNote, archivedNote, unarchiveConfirm } from './archive';

describe('archiveConfirm', () => {
  test('says they leave lists, lose access and roles, and who can undo it (Q172, Q174)', () => {
    expect(archiveConfirm('Ana Lima')).toEqual([
      'Archive Ana Lima?',
      'They leave every list, search and count here. Their access to the app is removed and their roles here end. An Administrator or CSO can unarchive them.',
    ]);
  });
});

describe('unarchiveConfirm', () => {
  test('says what is not restored', () => {
    expect(unarchiveConfirm('Ana Lima')).toEqual([
      'Unarchive Ana Lima?',
      'They come back into lists and searches. Their access, roles, household and activities are not restored; add them back by hand.',
    ]);
  });
});

describe('archivedNote', () => {
  test('here only', () => expect(archivedNote('2026-12-08T15:00:00Z', 'HERE')).toBe('Archived Dec 8, 2026.'));
  test('in SRP too', () => expect(archivedNote('2026-12-08T15:00:00Z', 'SRP')).toBe('Archived Dec 8, 2026, here and in SRP.'));
  test('no place given', () => expect(archivedNote('2026-12-08T15:00:00Z', null)).toBe('Archived Dec 8, 2026.'));
});

describe('ARCHIVE_MESSAGES', () => {
  test('words every refusal archive part A can give', () => {
    for (const code of ['NOT_FOUND', 'ALREADY_ARCHIVED', 'NOT_ARCHIVED', 'IN_SRP_NOT_YET', 'MAY_BE_IN_SRP', 'ON_ITS_WAY_TO_SRP',
      'MERGE_OPEN', 'ARCHIVE_OPEN', 'CONTACT_MUST_STAY', 'SELF_LOCKOUT', 'CLERK_NOT_CONFIGURED']) {
      expect(ARCHIVE_MESSAGES[code], code).toMatch(/\.$/);
    }
  });
  test('HAS_LOGIN is not worded: archive removes access (Q174)', () => {
    expect(ARCHIVE_MESSAGES.HAS_LOGIN).toBeUndefined();
  });
});

describe('archiveDoneNote (cluster-notebook #396)', () => {
  test('a login Clerk kept is worth saying', () => {
    expect(archiveDoneNote('LOGIN_NOT_DELETED')).toBe('Archived. Their access is removed, but the sign-in service kept their login: delete it in the Clerk dashboard.');
  });
  test('nothing otherwise', () => {
    expect(archiveDoneNote(null)).toBeNull();
    expect(archiveDoneNote('SOMETHING_ELSE')).toBeNull();
  });
});
