import { use, useEffect, useState, useSyncExternalStore } from 'react';
import { api, ApiError } from './client';
import { can, specials } from './entities';
import type { Filter, Rec } from './types';

/**
 * Keeps the lists that screens have opened. A list is loaded once, shown at once on the next visit, and read again
 * after every change and whenever it is older than a few seconds.
 */
type List = { rows: Rec[]; at: number; busy?: Promise<void>; error?: Error };
let cache: Record<string, List> = {};
let settings: Record<string, { value: any; busy?: Promise<void> }> = {};
let stamp = {};
let writes = 0;
const open = new Map<string, number>();
const listeners = new Set<() => void>();
const changed = () => {
  stamp = {};
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};
const useCache = () => useSyncExternalStore(subscribe, () => stamp);
export function clearCache() {
  cache = {};
  settings = {};
  changed();
}
const kebab = (s: string) => s.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase());
export const pathOf = (e: string) => `/${kebab(e)}`;
const row = (e: string, x: any): Rec => specials[e]?.row?.(x) ?? { ...x, _id: String(x.id) };
const PAGE = 500,
  MOST = 10_000;
async function fetchAll(e: string): Promise<Rec[]> {
  if (specials[e]) return (await api('GET', specials[e].path)).data.map((x: any) => row(e, x));
  const out: Rec[] = [];
  for (;;) {
    const r = await api('GET', `${pathOf(e)}?limit=${PAGE}&offset=${out.length}`);
    out.push(...r.data.map((x: any) => row(e, x)));
    if (!r.data.length || out.length >= Math.min(r.total, MOST)) return out;
  }
}
export function load(e: string): Promise<void> {
  const mine = cache;
  const l = (cache[e] ??= { rows: [], at: 0 });
  return (l.busy ??= fetchAll(e)
    .then(
      (rows) => {
        if (mine === cache) cache[e] = { rows, at: Date.now() };
      },
      (x: Error) => {
        const refused = x instanceof ApiError && x.status === 403;
        if (mine === cache)
          cache[e] =
            l.at && !refused
              ? { ...l, busy: undefined }
              : { rows: [], at: refused ? Date.now() : 0, error: refused ? undefined : x };
      },
    )
    .then(() => {
      if (mine === cache) changed();
    }));
}
export const retry = () => {
  for (const [k, l] of Object.entries(cache)) if (l.error) delete cache[k];
  changed();
};
const FRESH = 5_000;
function useOpen(e: string | undefined) {
  useEffect(() => {
    if (!e || !can(e, 'view')) return;
    open.set(e, (open.get(e) ?? 0) + 1);
    if (Date.now() - (cache[e]?.at ?? 0) > FRESH) void load(e);
    return () => {
      open.set(e, open.get(e)! - 1);
    };
  }, [e]);
}
/** Reads the open lists again, for example when someone returns to the tab. */
export function refresh() {
  writes++;
  listeners.forEach((l) => l());
  for (const [e, l] of Object.entries(cache)) {
    if (open.get(e)) void load(e);
    else l.at = Math.min(l.at, 1);
  }
}
export const matches = (r: Rec, f: Filter = {}) =>
  Object.entries(f).every(([k, v]) => (Array.isArray(v) ? v.includes(r[k]) : r[k] === v));
const none: Rec[] = [];
/** The records of one type. The screen shows "Loading" until the first answer arrives. */
export function useRows(e: string, f?: Filter): Rec[] {
  useCache();
  useOpen(e);
  if (!can(e, 'view')) return none;
  const l = cache[e];
  if (l?.error) throw l.error;
  if (!l?.at) use(load(e));
  const all = cache[e]?.rows ?? none;
  return f ? all.filter((r) => matches(r, f)) : all;
}
/** The same without waiting: empty until the answer arrives. For counts, suggestions and choices. */
export function useRowsSoon(e: string | undefined): Rec[] {
  useCache();
  useOpen(e);
  return (e && cache[e]?.rows) || none;
}
export const rows = (e: string) => cache[e]?.rows ?? none;

/** Puts a record the server just returned into its list, then reads everything on screen again. */
export function put(e: string, x: any): Rec {
  const r = row(e, x);
  const l = cache[e];
  if (l?.at)
    cache[e] = {
      ...l,
      rows: l.rows.some((y) => y._id === r._id) ? l.rows.map((y) => (y._id === r._id ? r : y)) : [r, ...l.rows],
    };
  changed();
  refresh();
  return r;
}
export const add = async (e: string, values: Record<string, any>) => put(e, await api('POST', pathOf(e), values));
export const edit = async (e: string, id: string, values: Record<string, any>, version?: number) =>
  put(e, await api('PATCH', `${pathOf(e)}/${id}`, version === undefined ? values : { ...values, version }));
export async function step(e: string, id: string, to: string, reason?: string, more?: Record<string, any>) {
  if (e === 'users') {
    await api('PATCH', `/users/${id}`, { status: to });
    return refresh();
  }
  put(e, await api('POST', `${pathOf(e)}/${id}/steps`, { to, ...(reason && { reason }), ...more }));
}
export async function remove(e: string, id: string) {
  await api('DELETE', `${pathOf(e)}/${id}`);
  const l = cache[e];
  if (l) cache[e] = { ...l, rows: l.rows.filter((r) => r._id !== id) };
  changed();
  refresh();
}
export const search = async (e: string, q: string): Promise<Rec[]> =>
  (await api('GET', `${pathOf(e)}?limit=4&q=${encodeURIComponent(q)}`)).data.map((x: any) => row(e, x));

// Settings: one saved object for each key ----------------------------------------------------
export function useSettings(key: string): Record<string, any> {
  useCache();
  const s = (settings[key] ??= { value: undefined });
  if (s.value === undefined)
    use(
      (s.busy ??= api('GET', `/settings/${key}`).then(
        (r) => {
          s.value = r.value ?? {};
        },
        (x) => {
          if (!(x instanceof ApiError) || x.status !== 403) s.busy = undefined;
          s.value = {};
        },
      )),
    );
  return s.value ?? {};
}
export const saveSettings = (key: string, values: Record<string, any>) =>
  putSetting(key, { ...settings[key]?.value, ...values });
export async function putSetting(key: string, value: any) {
  await api('PUT', `/settings/${key}`, { value });
  settings[key] = { value };
  changed();
  refresh();
}

/** Reads any other address, and reads it again after each change made here. Undefined until the answer arrives. */
export function useGet<T = any>(path: string | undefined): { data?: T; error?: string } {
  const n = useSyncExternalStore(subscribe, () => writes);
  const [r, set] = useState<{ path?: string; data?: T; error?: string }>({});
  useEffect(() => {
    if (!path) return;
    let on = true;
    api<T>('GET', path).then(
      (data) => on && set({ path, data }),
      (x: Error) => on && set({ path, error: x.message }),
    );
    return () => {
      on = false;
    };
  }, [path, n]);
  return r.path === path ? r : {};
}
