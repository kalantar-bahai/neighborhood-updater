import { auth } from '@clerk/nextjs/server';

const CLUSTER_NOTEBOOK_URL = process.env.CLUSTER_NOTEBOOK_URL || 'http://localhost:8000';

interface GraphQLResponse<T> {
  data?: T;
  errors?: { message: string; extensions?: { code?: string; [k: string]: unknown } }[];
}

// Thrown instead of a plain Error when cluster-notebook rejects a call for
// permission reasons (confirmed with cluster-notebook 2026-09-24:
// extensions.code === 'FORBIDDEN' is the contract; the message text is not --
// it's still "Not authenticated." even for a real permission denial, so callers
// should never rely on it, only on this error type).
export class ClusterNotebookForbiddenError extends Error {}

// Any other extensions.code (e.g. SRP_NAME_CLASH) -- callers branch on `.code`,
// never on the message text.
export class ClusterNotebookCodedError extends Error {
  // `message` carries the "cluster-notebook GraphQL error: " prefix for logs;
  // `upstreamMessage` is the raw first-error text, safe to show to users.
  // `extensions` is the full upstream extensions object (e.g. MOVE_REFUSED lists `people`).
  constructor(message: string, public code: string, public upstreamMessage: string, public extensions: Record<string, unknown> = {}) {
    super(message);
  }
}

export async function request<T>(query: string, variables: Record<string, unknown>): Promise<T> {
  const { getToken } = await auth();
  const token = await getToken();
  if (!token) {
    console.warn('cluster-notebook request: no Clerk session token available, sending unauthenticated');
  }

  const res = await fetch(CLUSTER_NOTEBOOK_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ query, variables }),
  });

  if (!res.ok) {
    throw new Error(`cluster-notebook request failed: ${res.status} ${res.statusText}`);
  }

  const json = (await res.json()) as GraphQLResponse<T>;
  if (json.errors?.length) {
    if (json.errors.some(e => e.extensions?.code === 'FORBIDDEN')) {
      throw new ClusterNotebookForbiddenError('cluster-notebook denied this request (FORBIDDEN)');
    }
    const message = `cluster-notebook GraphQL error: ${json.errors.map(e => e.message).join('; ')}`;
    const code = json.errors[0]?.extensions?.code;
    if (typeof code === 'string' && code) {
      throw new ClusterNotebookCodedError(message, code, json.errors[0].message, json.errors[0].extensions ?? {});
    }
    throw new Error(message);
  }
  if (json.data === undefined) {
    throw new Error('cluster-notebook response contained neither data nor errors');
  }
  return json.data as T;
}
