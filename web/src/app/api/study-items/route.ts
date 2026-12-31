import { NextResponse, type NextRequest } from 'next/server';
import { getStudyItems } from '@/lib/clusterNotebook';
import { clusterNotebookErrorResponse } from '@/lib/clusterNotebookError';
import { activityTypeFromParam } from '@kalantar-bahai/activity-ui';
import { requireSignedIn } from '@/lib/routeAuth';

// The grades, texts and books of one kind (?type=cc|jyg|sc), in SRP's order: the same for every place. The person
// chips take SRP's short code ("WJ") from it for a Books and Courses record with no activity (#688).
export async function GET(req: NextRequest) {
  const signedOut = await requireSignedIn();
  if (signedOut) return signedOut;
  const type = activityTypeFromParam(req.nextUrl.searchParams.get('type'));
  if (!type) return NextResponse.json({ error: 'Unknown activity type' }, { status: 400 });
  try {
    return NextResponse.json({ studyItems: await getStudyItems(type.code) });
  } catch (e: unknown) {
    return clusterNotebookErrorResponse(e);
  }
}
