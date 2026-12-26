import { createContext, useContext, type ComponentType } from 'react';
import { allowed, can, catalogue, session, type Filter, type Rec } from '@buildsphere/data';
import { slug } from './format';
import type { IconName } from './kit';

type Common = { sub?: string; title?: string };
export type Spec = Common &
  (
    | { k: 'list'; e: string; f?: Filter; cols?: string; sum?: string[]; readOnly?: boolean }
    | { k: 'detail' | 'edit'; e: string; f?: Filter }
    | { k: 'form'; e: string; f?: Filter }
    | { k: 'board'; e: string; lanes: string[]; f?: Filter }
    | { k: 'settings'; key: string; sections: [title: string, fields: string][] }
    | { k: 'report'; e: string; by: string; val: string; f?: Filter; unit?: 'money' | 'num' }
    | { k: 'thread' }
    | { k: 'auth'; step: 'signin' | 'otp' | 'forgot' | 'invite' | 'register' }
    | {
        k: 'page';
        C: ComponentType;
        open?: boolean;
        param?: boolean;
        detailOf?: string;
        needs?: string[];
        module?: string;
      }
  );
export type NavItem = { label: string; icon: IconName; ids: string[]; badge?: { e: string; f: Filter } };
export type AppDef = {
  key: string;
  name: string;
  variant: 'erp' | 'light' | 'rail' | 'top' | 'client';
  home: string;
  bell?: string;
  settings?: string;
  pitch: string;
  nav: NavItem[];
  screens: Record<string, Spec>;
  /** Extra buttons and panels on the pages of some record types. */
  extras?: Record<string, { actions?: ComponentType<{ r: Rec }>; panel?: ComponentType<{ r: Rec }> }>;
  /** Replaces the general "Add" form where a record is made in a special way. */
  forms?: Record<string, ComponentType<{ onDone: (r?: Rec) => void; onCancel: () => void }>>;
};

export const screenName = (id: string) => catalogue[id]?.[0] ?? id;
export const screenPath = (id: string, rec?: string) => `/${slug(screenName(id))}${rec ? `/${rec}` : ''}`;
export const AppCtx = createContext<AppDef>(null!);
export const useApp = () => useContext(AppCtx);
/** Finds the screen of a given kind for a record type, so lists link to the right record page. */
export const screenFor = (app: AppDef, k: Spec['k'], e: string, f?: Filter) =>
  (k === 'detail' ? Object.entries(app.screens).find(([, s]) => s.k === 'page' && s.detailOf === e)?.[0] : undefined) ??
  Object.entries(app.screens).find(
    ([, s]) => s.k === k && 'e' in s && s.e === e && (!('f' in s) || !s.f || JSON.stringify(s.f) === JSON.stringify(f)),
  )?.[0];

/** Whether the signed-in person may open a screen. The server checks every request again. */
export function mayOpen(s: Spec): boolean {
  switch (s.k) {
    case 'auth':
      return true;
    case 'settings':
      return session().me?.portal !== 'staff' || allowed('admin');
    case 'thread':
      return can('messages', 'view');
    case 'form':
      return (
        can(s.e, 'create') ||
        (['users', 'tenants'].includes(s.e) && can(s.e, 'view') && (s.e !== 'users' || allowed('admin', 'create')))
      );
    case 'edit':
      return can(s.e, 'edit');
    case 'page':
      return (
        (s.needs ?? (s.detailOf ? [s.detailOf] : [])).every((e) => can(e, 'view')) && (!s.module || allowed(s.module))
      );
    default:
      return can(s.e, 'view');
  }
}
