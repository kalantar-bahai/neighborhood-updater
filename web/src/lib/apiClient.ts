// The browser's requests to this app's own /api routes.

// An answer's parsed body (`any`, as Response.json gives it).
type Body = Awaited<ReturnType<Response['json']>>;

// A request with a JSON body. A string body is already JSON (see lib/savePayloads) and is sent as it is.
export function sendJson(url: string, method: 'POST' | 'PUT' | 'PATCH' | 'DELETE', body: string | object): Promise<Response> {
  return fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

// Three ways to read an answer. Each throws the answer's own `error` (else `fallback`) when it failed; they differ
// in what a body that isn't JSON (a server error page, say) does.

// It throws `fallback` rather than a parse error, even on a successful status.
export async function readJson(res: Response, fallback: string) {
  const data = await res.json().catch(() => null);
  if (!res.ok || data === null) throw new Error(data?.error || fallback);
  return data;
}

// It throws the parse error itself, whatever the status.
export async function readJsonStrict(res: Response, fallback: string) {
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || fallback);
  return data;
}

// It reads as {}: `fallback` on a failed status, success otherwise.
export async function readJsonLenient(res: Response, fallback: string) {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || fallback);
  return data;
}

// The /api/admin routes also report a failure as an `error` on a successful status. These never throw: `error` is
// the words to show, '' when it worked. `failed` has no full stop; a request that got no answer adds
// "Please try again.". `data` is the answer's body ({} when there is none).
type AdminAnswer = { data: Body; error: string };

async function adminAnswer(request: () => Promise<{ ok: boolean; data: Body }>, failed: string): Promise<AdminAnswer> {
  try {
    const { ok, data } = await request();
    return { data, error: !ok || data.error ? data.error || `${failed}.` : '' };
  } catch {
    return { data: {}, error: `${failed}. Please try again.` };
  }
}

// A read: a body that isn't JSON counts as no answer.
export function adminRead(url: string, failed: string): Promise<AdminAnswer> {
  return adminAnswer(async () => {
    const res = await fetch(url);
    const data = await res.json();
    return { ok: res.ok, data };
  }, failed);
}

// A write: a body that isn't JSON reads as {}, so only the status says whether it worked.
export function adminWrite(url: string, method: 'POST' | 'PATCH' | 'DELETE', body: object, failed: string): Promise<AdminAnswer> {
  return adminAnswer(async () => {
    const res = await sendJson(url, method, body);
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, data };
  }, failed);
}

// A new person, created from a search box at a nucleus.
export async function createIndividual(nucleus: string, name: string): Promise<{ id: string; name: string }> {
  return readJsonStrict(await sendJson('/api/individuals', 'POST', { nucleus, name }), 'Create failed');
}
