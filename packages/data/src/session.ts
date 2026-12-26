import { useSyncExternalStore } from 'react';
import { api, ApiError, renew, setPortal, setToken, type CodeNeeded, type Membership, type Tokens } from './client';
import { clearCache } from './store';

export type Me = {
  user: { id: string; name: string; email: string | null; phone: string | null; mfa: boolean };
  portal: 'staff' | 'contractor' | 'supplier' | 'client' | 'platform';
  role: string | null;
  approveLimit: number;
  company: { id: string; name: string; status: string } | null;
  partner: { id: string; name: string; kind: string; status: string } | null;
  permissions: Record<string, string[]>;
  modules: string[] | null;
};
type State = {
  status: 'checking' | 'out' | 'in' | 'down';
  me?: Me;
  current?: Membership;
  memberships: Membership[];
  error?: string;
};
let state: State = { status: 'checking', memberships: [] };
let app = '';
const listeners = new Set<() => void>();
const set = (s: State) => {
  state = s;
  listeners.forEach((l) => l());
};
export const useSession = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => {
        listeners.delete(l);
      };
    },
    () => state,
  );
export const session = () => state;
/** The signed-in person. Only screens behind the sign-in use this. */
export const useMe = () => useSession().me!;
export const orgName = (m: Me) => m.company?.name ?? m.partner?.name ?? 'BuildSphere platform';

const out = () => {
  setToken('');
  clearCache();
  set({ status: 'out', memberships: [] });
};
async function enter(t: Tokens) {
  setToken(t.accessToken);
  if (t.current.portal !== app) {
    const own = t.memberships.find((m) => m.portal === app);
    if (!own) {
      await api('POST', '/auth/logout').catch(() => undefined);
      out();
      throw new ApiError(
        403,
        'wrong_portal',
        `This account belongs to the ${t.current.portal === 'erp' ? 'ERP' : t.current.portal} portal. Sign in there.`,
      );
    }
    t = await api<Tokens>('POST', '/auth/switch', { membershipId: own.id, cookie: true });
    setToken(t.accessToken);
  }
  clearCache();
  const me = await api<Me>('GET', '/me');
  set({ status: 'in', me, current: t.current, memberships: t.memberships.filter((m) => m.portal === app) });
}
/** Runs once when the portal opens. */
export async function start(portal: string) {
  app = portal;
  setPortal(portal, out);
  try {
    const t = await renew();
    if (t) await enter(t);
    else out();
  } catch (e) {
    if (e instanceof ApiError && e.status && e.status < 500) out();
    else set({ status: 'down', memberships: [], error: (e as Error).message });
  }
}
const done = async (r: Tokens | CodeNeeded): Promise<CodeNeeded | undefined> => {
  if ('codeRequired' in r) return r;
  await enter(r);
};
const post = (path: string, body: object) =>
  api<Tokens | CodeNeeded>('POST', path, { ...body, cookie: true }).then(done);
export const signIn = (identifier: string, password: string) => post('/auth/login', { identifier, password });
export const sendCode = (identifier: string) => api('POST', '/auth/code', { identifier });
export const confirmCode = (code: string, by: { identifier: string } | { codeToken: string }) =>
  post('/auth/code/verify', { code, ...by });
export const forgot = (identifier: string) => api('POST', '/auth/password/forgot', { identifier });
export const resetPassword = (code: string, password: string) => post('/auth/password/reset', { code, password });
export const acceptInvite = (code: string, name: string, password: string) =>
  post('/auth/invitation/accept', { code, name, password });
export const register = (v: object) => api('POST', '/auth/register', v);
export async function switchCompany(membershipId: string) {
  await enter(await api<Tokens>('POST', '/auth/switch', { membershipId, cookie: true }));
}
export async function signOut() {
  await api('POST', '/auth/logout').catch(() => undefined);
  out();
}
