import { defs, planModule } from './schema';
import { session } from './session';
import type { Action, Entity, EntityDef, Field, FieldType, Rec } from './types';

const T: Record<string, FieldType> = { m: 'money', n: 'num', d: 'date', s: 'status', p: 'pct', o: 'option', l: 'long' };
const shown = (s: string): Field[] =>
  s.split(',').map((x) => {
    const [key, label, t] = x.split(':');
    return { key, label, type: T[t] ?? 'text', calc: true };
  });
const at = (s: string | null) => {
  const d = s ? new Date(s) : undefined;
  return d ? { day: d.toLocaleDateString('en-CA'), time: d.toTimeString().slice(0, 5) } : { day: '', time: '' };
};
type Special = EntityDef & { path: string; row?: (x: any) => Rec; who: string[] };
const log = (x: any): Rec => ({
  _id: String(x.id),
  when: at(x.at).day,
  time: at(x.at).time,
  who: x.who,
  action: x.action,
  what: x.record ?? defs[x.resource]?.one ?? x.resource,
  note: x.note ?? '',
});
const logFields = shown('when:Date:d,time:Time,who:Person:o,action:Action:o,what:Record,note:Note:l');
/** Lists that have their own address instead of the general one. */
export const specials: Record<string, Special> = {
  stock: {
    path: '/stock',
    one: 'stock line',
    module: 'inventory',
    owner: 'tenant',
    who: ['staff'],
    fields: shown(
      'material:Material:o,store:Store:o,onhand:On hand:n,reserved:Reserved:n,transit:In transit:n,reorder:Reorder at:n,unit:Unit:o,rate:Rate:m,value:Value:m',
    ),
  },
  contractorLedger: {
    path: '/contractor-ledger',
    one: 'ledger entry',
    module: 'raBills',
    owner: 'tenant',
    who: ['staff', 'contractor'],
    fields: shown('date:Date:d,contractor:Contractor:o,doc:Bill,billed:Billed:m,paid:Paid:m,balance:Still to pay:m'),
  },
  earnings: {
    path: '/earnings',
    one: 'payout',
    module: '',
    owner: '',
    who: ['supplier'],
    fields: shown(
      'invoice:Invoice,order:Order,buyer:Buyer:o,date:Date:d,sale:Sale:m,fee:Fee:m,net:You receive:m,due:Due:d,status:Status:s',
    ),
  },
  notices: {
    path: '/notifications',
    one: 'notification',
    module: '',
    owner: '',
    who: ['staff', 'contractor', 'supplier', 'client', 'platform'],
    fields: shown('title:Title,detail:Detail:l,date:Date:d,time:Time,status:Status:s'),
    row: (x) => ({
      ...x,
      _id: x.id,
      date: at(x.createdAt).day,
      time: at(x.createdAt).time,
      status: x.readAt ? 'Read' : 'Unread',
    }),
  },
  audit: {
    path: '/audit?limit=500',
    one: 'audit entry',
    module: 'admin',
    owner: 'tenant',
    who: ['staff'],
    fields: logFields,
    row: log,
  },
  platformAudit: {
    path: '/audit?limit=500',
    one: 'audit entry',
    module: '',
    owner: '',
    who: ['platform'],
    fields: logFields,
    row: log,
  },
  users: {
    path: '/users',
    one: 'user',
    module: 'admin',
    owner: 'tenant',
    who: ['staff'],
    fields: shown(
      'name:Name,email:Email,phone:Mobile,role:Role:o,access:Projects:o,last:Last active:d,mfa:Two-step sign-in:o,status:Status:s',
    ),
    row: (x) => ({
      ...x,
      _id: x.membershipId,
      role: x.role ?? 'Client',
      access: x.projectIds ? `${x.projectIds.length} chosen` : 'All',
      last: at(x.lastActive).day,
      mfa: x.mfa ? 'On' : 'Off',
      steps:
        x.status === 'Inactive'
          ? [{ label: 'Activate', to: 'Active' }]
          : [{ label: 'Deactivate', to: 'Inactive', reason: true }],
    }),
  },
  roles: {
    path: '/roles',
    one: 'role',
    module: 'admin',
    owner: 'tenant',
    who: ['staff'],
    fields: shown('name:Role,people:People:n,approveLimit:Approval limit:m,offline:Works offline:o,status:Status:s'),
    row: (x) => ({ ...x, _id: x.id, offline: x.offline ? 'Yes' : 'No', offlineOn: x.offline }),
  },
  admins: {
    path: '/platform/team',
    one: 'platform user',
    module: '',
    owner: '',
    who: ['platform'],
    fields: shown('name:Name,email:Email,mfa:Two-step sign-in:o,last:Last active:d,status:Status:s'),
    row: (x) => ({ ...x, _id: x.id, mfa: x.mfa ? 'On' : 'Off', last: at(x.lastActive).day }),
  },
  usage: {
    path: '/platform/usage',
    one: 'usage line',
    module: '',
    owner: '',
    who: ['platform'],
    fields: shown(
      'company:Company:o,active:Active people:n,actions:Actions:n,reports:Daily reports:n,mobile:Entries from phones:n,storage:Storage GB:n',
    ),
  },
  contractorProjects: {
    path: '/contractor-projects',
    one: 'project',
    module: '',
    owner: '',
    who: ['contractor'],
    fields: shown(
      'name:Project,builder:Builder:o,orders:Work orders:n,value:Order value:m,start:Start:d,finish:Finish:d,done:Work done:p,status:Status:s',
    ),
  },
  myBuilders: {
    path: '/my-builders',
    one: 'builder',
    module: '',
    owner: '',
    who: ['contractor', 'supplier'],
    fields: shown('builder:Builder'),
  },
  approvals: {
    path: '/approvals',
    one: 'approval',
    module: '',
    owner: '',
    who: ['staff'],
    fields: shown('title:Request,project:Project:o,amount:Amount:m'),
  },
};
export const entities: Record<string, Entity> = Object.fromEntries(
  Object.entries({ ...defs, ...specials } as Record<string, EntityDef>).map(([key, d]) => [key, { ...d, key }]),
);
/** Record types the server adds by itself, from another document. */
const made = new Set(['raBills', 'retentions', 'taxes', 'grns', 'quotations', 'downloads']);

/** Mirrors the server's rules, so people do not see buttons that would be refused. The server always checks again. */
export function can(e: string, action: Action): boolean {
  const me = session().me;
  if (!me) return false;
  const s = specials[e],
    d = entities[e];
  if (!d) return false;
  const staff = (module: string, a: Action = action) => {
    const plan = planModule[module] ?? 'core';
    if (plan !== 'core' && me.modules && !me.modules.includes(plan)) return false;
    return !!me.permissions[module]?.includes(a);
  };
  if (s) {
    if (!s.who.includes(me.portal)) return false;
    if (action !== 'view') return e === 'users' && staff('admin');
    return me.portal !== 'staff' || !s.module || staff(s.module);
  }
  if (action === 'create' && (made.has(e) || e === 'tenants')) return false;
  if (me.portal === 'platform')
    return (
      ['platform', 'tenant-billing', 'shared'].includes(d.owner) ||
      ['listings', 'verifications', 'disputes'].includes(e)
    );
  if (me.portal === 'staff') {
    if (e === 'listings' || e === 'marketCategories') return action === 'view' && staff('procurement');
    if (d.owner === 'tenant-billing') return action === 'view' && staff('admin');
    if (d.owner === 'platform' || d.owner === 'partner') return false;
    return staff(d.module);
  }
  const letter = { view: 'r', export: 'r', create: 'c', submit: 'a', approve: 'a', edit: 'u', delete: 'd' }[action];
  return !!d.portal?.[me.portal]?.includes(letter);
}
/** For screens that are not about one record type. */
export function allowed(module: string, action: Action = 'view') {
  const me = session().me;
  if (!me) return false;
  if (me.portal !== 'staff') return true;
  const plan = planModule[module] ?? 'core';
  return (plan === 'core' || !me.modules || me.modules.includes(plan)) && !!me.permissions[module]?.includes(action);
}
