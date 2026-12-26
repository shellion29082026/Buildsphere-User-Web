/** Talks to the BuildSphere API. The access token stays in memory; the browser keeps the refresh token in an HttpOnly cookie. */
export const BASE: string = import.meta.env.VITE_API_URL ?? '/api/v1';
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly fields: Record<string, string> = {},
  ) {
    super(message);
  }
}
export type Membership = { id: string; portal: string; company: string; role: string | null };
export type Tokens = {
  accessToken: string;
  user: { id: string; name: string; email: string | null; phone: string | null };
  current: Membership;
  memberships: Membership[];
};
export type CodeNeeded = { codeRequired: true; codeToken: string };
let portal = '';
let token = '';
let ended: () => void = () => {};
export const setPortal = (p: string, onEnd: () => void) => {
  portal = p;
  ended = onEnd;
};
export const setToken = (t: string) => {
  token = t;
};
async function call(method: string, path: string, body?: unknown): Promise<Response> {
  const raw = body instanceof Blob;
  try {
    return await fetch(BASE + path, {
      method,
      credentials: 'include',
      headers: {
        'X-BuildSphere': '1',
        'X-Portal': portal,
        ...(token && { Authorization: `Bearer ${token}` }),
        ...(body !== undefined && {
          'Content-Type': raw ? body.type || 'application/octet-stream' : 'application/json',
        }),
      },
      body: body === undefined ? undefined : raw ? body : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'offline', 'The server cannot be reached. Check your connection and try again.');
  }
}
async function fail(r: Response): Promise<never> {
  const b = await r.json().catch(() => undefined);
  const e = b?.error;
  throw new ApiError(
    r.status,
    e?.code ?? 'error',
    e?.message ??
      (r.status >= 500 ? 'The server had a problem. Try again in a moment.' : 'This did not work. Try again.'),
    e?.fields,
  );
}
/** Tabs share one refresh cookie, so only one tab may renew it at a time. */
let renewing: Promise<Tokens | undefined> | undefined;
export const renew = () =>
  (renewing ??= (async () => {
    const go = async () => {
      token = '';
      const r = await call('POST', '/auth/refresh', {});
      if (r.status === 401 || r.status === 403 || r.status === 422) return undefined;
      if (!r.ok) return fail(r);
      const t = (await r.json()) as Tokens;
      token = t.accessToken;
      return t;
    };
    try {
      return navigator.locks ? await navigator.locks.request(`buildsphere-${portal}`, go) : await go();
    } finally {
      renewing = undefined;
    }
  })());
async function send(method: string, path: string, body?: unknown): Promise<Response> {
  if (renewing && !path.startsWith('/auth/')) await renewing.catch(() => undefined);
  let r = await call(method, path, body);
  if (r.status === 401 && token && !path.startsWith('/auth/login')) {
    if (!(await renew())) {
      ended();
      throw new ApiError(401, 'sign_in', 'Your session has ended. Sign in again.');
    }
    r = await call(method, path, body);
  }
  return r.ok ? r : fail(r);
}
export async function api<T = any>(
  method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE',
  path: string,
  body?: unknown,
): Promise<T> {
  const r = await send(method, path, body);
  return r.status === 204 ? (undefined as T) : ((await r.json()) as T);
}
export const blob = async (path: string) => (await send('GET', path)).blob();
