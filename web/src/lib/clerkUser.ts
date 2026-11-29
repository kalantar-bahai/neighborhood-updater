import { currentUser } from '@clerk/nextjs/server';

const LOOKUP_MS = 5000;
const TOO_SLOW = Symbol('too slow');

// Human-readable identity for display/audit purposes only (e.g. the "last saved
// by" line) -- never used as the authorization key. Authorization keys on the
// Clerk user id instead (see access.ts), because email is mutable.
// Display only, so a lookup that fails or takes over 5 seconds gives "" instead of holding up or failing the page.
export async function getCurrentUserEmail(): Promise<string> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const tooSlow = new Promise<typeof TOO_SLOW>(resolve => { timer = setTimeout(() => resolve(TOO_SLOW), LOOKUP_MS); });
  try {
    const user = await Promise.race([currentUser(), tooSlow]);
    if (user === TOO_SLOW) {
      console.error('Clerk user lookup took too long; showing no email');
      return '';
    }
    return user?.primaryEmailAddress?.emailAddress ?? 'unknown';
  } catch (e: unknown) {
    console.error('Clerk user lookup failed; showing no email', e);
    return '';
  } finally {
    clearTimeout(timer);
  }
}
