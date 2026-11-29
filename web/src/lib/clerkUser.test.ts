import { describe, test, expect, vi, beforeEach } from 'vitest';

vi.mock('@clerk/nextjs/server', () => ({
  currentUser: vi.fn(),
}));

import { getCurrentUserEmail } from './clerkUser';
import { currentUser } from '@clerk/nextjs/server';

const mockCurrentUser = vi.mocked(currentUser);

beforeEach(() => {
  vi.clearAllMocks();
});

describe('getCurrentUserEmail', () => {
  test('returns the primary email address when set', async () => {
    mockCurrentUser.mockResolvedValue({
      primaryEmailAddress: { emailAddress: 'alice@x.com' },
    } as never);
    expect(await getCurrentUserEmail()).toBe('alice@x.com');
  });

  test('returns "unknown" when there is no signed-in user', async () => {
    mockCurrentUser.mockResolvedValue(null);
    expect(await getCurrentUserEmail()).toBe('unknown');
  });

  test('returns "unknown" when the user has no primary email', async () => {
    mockCurrentUser.mockResolvedValue({ primaryEmailAddress: null } as never);
    expect(await getCurrentUserEmail()).toBe('unknown');
  });

  test('returns "" when the lookup fails, so the page still loads', async () => {
    mockCurrentUser.mockRejectedValue(new Error('fetch failed'));
    expect(await getCurrentUserEmail()).toBe('');
  });

  test('returns "" when the lookup takes longer than 5 seconds', async () => {
    vi.useFakeTimers();
    try {
      mockCurrentUser.mockReturnValue(new Promise(() => {}) as never);
      const email = getCurrentUserEmail();
      await vi.advanceTimersByTimeAsync(5000);
      expect(await email).toBe('');
    } finally {
      vi.useRealTimers();
    }
  });
});
