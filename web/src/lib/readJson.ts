// A JSON answer's body. On a failure throws the answer's own `error`, else `fallback`; a body that isn't JSON
// (a server error page, say) also throws `fallback` rather than a parse error.
export async function readJson(res: Response, fallback: string) {
  const data = await res.json().catch(() => null);
  if (!res.ok || data === null) throw new Error(data?.error || fallback);
  return data;
}
