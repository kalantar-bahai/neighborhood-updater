import { NextResponse } from 'next/server';

// Public: which commit the live app is running (#360). No sign-in (Clerk's proxy protects no route by itself, and
// this one never asks it), no call to anything else, nothing secret or personal: cheap enough to poll every minute.
// Run per request and never cached, so it always reports the deployment that answers.
export const dynamic = 'force-dynamic';

export function GET() {
  return NextResponse.json(
    { service: 'web', commit: process.env.VERCEL_GIT_COMMIT_SHA || null },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
