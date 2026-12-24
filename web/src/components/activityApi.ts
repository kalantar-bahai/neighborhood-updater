import type { ActivityChangeBody } from '@kalantar-bahai/activity-ui';
import { sendJson } from '@/lib/apiClient';
import type { ActivityChange } from '@/lib/clusterNotebook';

// Sends one guided change (#259). Never throws: `error` is the words to show and `code` cluster-notebook's refusal
// code, when there is one, so a screen can word it itself (PERSON_NOT_IN_SRP names the person). On success, `change`
// is the change cluster-notebook made (a create's tells where to go back to, #570).
export async function sendActivityChange(body: ActivityChangeBody): Promise<{ ok: true; change: ActivityChange | null } | { ok: false; error: string; code: string | null }> {
  try {
    const res = await sendJson('/api/activities/changes', 'POST', body);
    if (res.ok) return { ok: true, change: (await res.json().catch(() => ({}))).change ?? null };
    const data = await res.json().catch(() => ({}));
    return { ok: false, error: data.error || "That change couldn't be made. Please try again.", code: data.code ?? null };
  } catch {
    return { ok: false, error: "That change couldn't be sent. Check the connection and try again.", code: null };
  }
}
