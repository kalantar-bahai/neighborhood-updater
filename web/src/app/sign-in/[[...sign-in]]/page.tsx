import Link from 'next/link';
import { cookies, headers } from 'next/headers';
import { SignIn } from '@clerk/nextjs';
import RefreshSession from '@/components/RefreshSession';
import { returnPath, shouldRefresh } from '@/lib/signInRecovery';

// Catch-all route ([[...sign-in]]): Clerk's <SignIn /> component needs every
// sub-step (factor-one, sso-callback, etc.) to resolve under /sign-in/*.
// A reload whose token ran out and couldn't be refreshed on the server, with a session cookie (#621): refresh in the
// browser and go back, rather than a <SignIn /> that renders nothing and loops. Otherwise Clerk's sign-in, as before.
export default async function SignInPage({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  const h = await headers();
  const reason = h.get('x-clerk-auth-reason');
  const names = (await cookies()).getAll().map(c => c.name);
  const { redirect_url } = await searchParams;
  const origin = `${h.get('x-forwarded-proto') ?? 'https'}://${h.get('host') ?? ''}`;
  const refresh = shouldRefresh(reason, names);
  return (
    <div className="signin-page">
      <div>
        {refresh ? <RefreshSession returnTo={returnPath(typeof redirect_url === 'string' ? redirect_url : null, origin)} /> : <SignIn />}
        {/* Google's OAuth verification checks that the sign-in flow itself links to
            both, not just that the URLs exist somewhere, 2026-10-09. */}
        <div className="signin-legal-links">
          <Link href="/privacy">Privacy Policy</Link>
          <Link href="/terms">Terms of Service</Link>
        </div>
      </div>
    </div>
  );
}
