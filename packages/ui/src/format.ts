import type { Field } from '@buildsphere/data';
export const inr = (n: number, d = 0) =>
  (n < 0 ? '−' : '') +
  '₹' +
  Math.abs(n).toLocaleString('en-IN', { minimumFractionDigits: d, maximumFractionDigits: d });
export const short = (n: number) => {
  const a = Math.abs(n);
  const s = n < 0 ? '−₹' : '₹';
  return a >= 1e7 ? `${s}${(a / 1e7).toFixed(2)} Cr` : a >= 1e5 ? `${s}${(a / 1e5).toFixed(2)} L` : inr(n);
};
export const num = (n: number) => n.toLocaleString('en-IN', { maximumFractionDigits: 4 });
/** Today on this device, as 2026-12-25. */
export const TODAY = new Date().toLocaleDateString('en-CA');
export const inDays = (n: number, from = TODAY) => {
  const d = new Date(from + 'T00:00:00');
  d.setDate(d.getDate() + n);
  return d.toLocaleDateString('en-CA');
};
/** Monday of the week a date falls in. */
export const monday = (d = TODAY) => inDays(-((new Date(d + 'T00:00:00').getDay() + 6) % 7), d);
export const longDay = (d = TODAY) =>
  new Date(d + 'T00:00:00').toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
export const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
};
export const day = (s: string, year = true) => {
  if (!/^\d{4}-\d\d-\d\d/.test(s ?? '')) return s || 'Not set';
  const d = new Date(s.slice(0, 10) + 'T00:00:00');
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(year && { year: 'numeric' }) });
};
export const daysBetween = (a: string, b: string) => Math.round((+new Date(b) - +new Date(a)) / 864e5);
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
export const initials = (s: string) =>
  s
    .split(' ')
    .map((x) => x[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
const good =
  'Active,Approved,Done,Paid,Posted,Passed,Valid,Current,Verified,Online,Accepted,Received,Matched,Won,On track,Working,On,Listed,Published,Allowed,Read,Sent,Ready,Selected,Filed,Resolved,Allowed'.split(
    ',',
  );
const warn =
  'Waiting,In progress,Due,Planned,Expiring,Slipping,Part received,Conditional,To do,New,Trial,Held,In transit,Suggested,Requested,Negotiation,Ready to load,On trial,Scheduled,Documents needed,Unread,Reminded,To file,Billed,Testing,Escalated'.split(
    ',',
  );
const bad =
  'Overdue,Expired,Rejected,Returned,Blocked,At risk,Failed,Mismatch,Breakdown,Offline,Lost,Suspended,Payment failed,Confirmed,Unmatched,Declined,Absent,Missing'.split(
    ',',
  );
export const tone = (s: string) => (good.includes(s) ? 'g' : warn.includes(s) ? 'y' : bad.includes(s) ? 'x' : '');
export const plain = (v: any, f: Pick<Field, 'type'>): string =>
  v === undefined || v === null || v === ''
    ? 'Not set'
    : f.type === 'money'
      ? inr(v)
      : f.type === 'num'
        ? num(v)
        : f.type === 'pct'
          ? `${v}%`
          : f.type === 'date'
            ? day(v)
            : f.type === 'bool'
              ? v
                ? 'Yes'
                : 'No'
              : String(v);
export function csv(name: string, head: string[], body: (string | number)[][]) {
  const cell = (x: string | number) => {
    let s = String(x);
    if (typeof x === 'string' && /^[=+\-@]/.test(s)) s = `'${s}`;
    return /[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
  };
  const url = URL.createObjectURL(
    new Blob(['\ufeff' + [head, ...body].map((r) => r.map(cell).join(',')).join('\n')], { type: 'text/csv' }),
  );
  const a = document.createElement('a');
  a.href = url;
  a.download = `${slug(name)}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export const sum = (l: Record<string, any>[], k: string): number => l.reduce((n, r) => n + (+r[k] || 0), 0);
