import { useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  add,
  api,
  ApiError,
  can,
  edit,
  entities,
  pathOf,
  refresh,
  session,
  step as takeStep,
  useGet,
  useRows,
  useRowsSoon,
  type Field,
  type Filter,
  type Rec,
  type Step,
} from '@buildsphere/data';
import { mayOpen, screenFor, screenPath, useApp } from './app-context';
import { Files } from './files';
import { cap, csv, day, initials, plain, short, TODAY } from './format';
import { Avatar, Bar, Btn, Chip, Dialog, Input, Pane, Tabs, toast } from './kit';

export const cell = (r: Rec, f: Field): ReactNode => {
  const v = r[f.key];
  if (f.type === 'status') return v ? <Chip>{v}</Chip> : '';
  if (f.type === 'pct' && typeof v === 'number')
    return (
      <div style={{ minWidth: 110 }}>
        <span className="small">{v}%</span>
        <Bar value={v} color={/storage/i.test(f.key) && v > 90 ? 'var(--red)' : undefined} />
      </div>
    );
  if (f.type === 'long')
    return (
      <div className="clamp" title={v}>
        {v}
      </div>
    );
  return plain(v, f);
};

/** Where suggestions come from, beyond the values already used. */
const lookups: Record<string, [string, string]> = {
  contractor: ['contractors', 'name'],
  supplier: ['suppliers', 'name'],
  client: ['clients', 'name'],
  employer: ['contractors', 'name'],
  party: ['suppliers', 'name'],
  unit: ['units', 'symbol'],
  trade: ['trades', 'name'],
  code: ['costs', 'code'],
  item: ['boqItems', 'item'],
  role: ['roles', 'name'],
  gst: ['', ''],
};
const people = new Set('by owner who engineer manager keeper head reviewer operator pilot checked person'.split(' '));
const lookup = (key: string) => (people.has(key) ? (['users', 'name'] as const) : lookups[key]);
/** Suggestions for a field: usual words, values already used and names from the linked list. */
export function useChoices(e: string, f: Pick<Field, 'key' | 'options' | 'strict'>): string[] {
  const l = f.strict ? undefined : lookup(f.key);
  const own = useRowsSoon(e),
    more = useRowsSoon(l?.[0] || undefined);
  return useMemo(() => {
    if (f.strict) return f.options!;
    const all = [...(f.options ?? []), ...own.map((r) => r[f.key]), ...(l ? more.map((r) => r[l[1]]) : [])];
    return [...new Set(all.filter((x) => x !== undefined && x !== null && x !== '').map(String))].sort((a, b) =>
      a.localeCompare(b, 'en', { numeric: true }),
    );
  }, [own, more, f, l]);
}
/** Values the server sets itself. They are sent only because the record needs them. */
const server: Record<string, Record<string, unknown>> = {
  orders: { received: 0 },
  clientInvoices: { received: 0 },
  measurements: { accepted: 0, by: 'Not checked' },
};
/** What the server fills in when a contractor, supplier or client adds something. */
const portalSets: Record<string, string[]> = {
  changes: ['by', 'cost', 'days'],
  complaints: ['raised', 'owner'],
  tickets: ['raised', 'owner'],
  disputes: ['raised'],
};
const today = new Set(['date', 'raised', 'asked', 'found', 'requested']);
const ownKind: Record<string, string> = { contractor: 'contractors', supplier: 'suppliers', client: 'clients' };

function Choice({
  e,
  f,
  v,
  onChange,
  error,
  label,
}: {
  e: string;
  f: Field;
  v: any;
  onChange: (x: any) => void;
  error?: string;
  label: string;
}) {
  const list = useChoices(e, f);
  return <Input label={label} value={v} onChange={onChange} error={error} options={list} free={!f.strict} />;
}
function Linked({
  f,
  v,
  name,
  onChange,
  error,
  label,
  builder,
}: {
  f: Field;
  v: any;
  name?: string;
  onChange: (x: any) => void;
  error?: string;
  label: string;
  builder?: boolean;
}) {
  const e = builder ? 'myBuilders' : f.ref!;
  const list = useRowsSoon(e);
  const key = builder ? 'builder' : entities[f.ref!].label!;
  const pairs = useMemo(() => {
    const all = list
      .map((r): [string, string] => {
        const second = entities[e].fields.find((x) => x.key !== key && ['text', 'option', 'ref'].includes(x.type));
        return [r._id, ['no', 'code'].includes(key) && second ? `${r[key]}, ${r[second.key] ?? ''}` : String(r[key])];
      })
      .sort((a, b) => a[1].localeCompare(b[1], 'en', { numeric: true }));
    return v && name && !all.some((x) => x[0] === v) ? [[v, name] as [string, string], ...all] : all;
  }, [list, v, name, e, key]);
  return (
    <Input
      label={label}
      value={v}
      onChange={onChange}
      error={error}
      pairs={pairs}
      hint={
        !pairs.length && (builder || can(e, 'view'))
          ? `Add ${builder ? 'a builder' : `a ${entities[e].one}`} first`
          : undefined
      }
    />
  );
}

export function RecordForm({
  e,
  record,
  preset,
  start,
  onDone,
  onCancel,
}: {
  e: string;
  record?: Rec;
  preset?: Filter;
  /** Values to begin with. The person can change them. */
  start?: Record<string, any>;
  onDone: (r?: Rec) => void;
  onCancel: () => void;
}) {
  const ent = entities[e];
  const me = session().me!;
  const builders = useRowsSoon(['contractor', 'supplier'].includes(me.portal) ? 'myBuilders' : undefined);
  const fixed = Object.fromEntries(Object.entries(preset ?? {}).filter(([, v]) => typeof v === 'string'));
  const sets = server[e] ?? {};
  const [v, set] = useState<Record<string, any>>(() => {
    if (record)
      return Object.fromEntries(
        ent.fields.map((f) => [f.key, f.type === 'ref' ? (record[f.key + 'Id'] ?? '') : (record[f.key] ?? '')]),
      );
    const out: Record<string, any> = { ...fixed };
    for (const f of ent.fields) {
      if (f.type === 'date' && today.has(f.key)) out[f.key] = TODAY;
      if (f.key === 'by' && f.type === 'option') out.by = me.user.name;
      if (f.type === 'bool') out[f.key] = false;
    }
    return { ...out, ...start };
  });
  const fields = ent.fields.filter((f) => {
    if (f.calc || f.type === 'status' || f.key in fixed || f.key in sets) return false;
    if (f.key === 'no' && !['supplierInvoices', 'drawings'].includes(e)) return false;
    if (me.portal !== 'staff' && me.portal !== 'platform') {
      if (portalSets[e]?.includes(f.key)) return false;
      if (f.ref && f.ref === ownKind[me.portal])
        return (
          !record &&
          me.portal !== 'client' &&
          builders.length > 1 &&
          !ent.fields.some((x) => x.ref === 'workOrders' || x.ref === 'orders' || x.ref === 'dispatches')
        );
      if (me.portal === 'client' && f.key === 'clientVisible') return false;
    }
    if (e === 'moves' && f.key === 'toStore') return (v.kind ?? fixed.kind) === 'Transfer';
    return true;
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [general, setGeneral] = useState('');
  const [busy, setBusy] = useState(false);
  const order = e === 'orders' && !record;
  const billing = !record && me.portal === 'platform' && ['tenant-billing', 'shared'].includes(ent.owner);
  const companies = useRowsSoon(billing ? 'tenants' : undefined);
  // An order already says who the contractor or supplier is.
  const source = ent.fields.find((f) => f.key === 'order' && f.ref)?.ref;
  const sources = useRowsSoon(source);
  const requests = useRowsSoon(order ? 'requisitions' : undefined).filter((r) => r.status === 'Approved');
  const show = (bad: Record<string, string>) => {
    setErrors(bad);
    requestAnimationFrame(() => document.querySelector<HTMLElement>('[aria-invalid=true]')?.focus());
  };
  const submit = async (ev: FormEvent) => {
    ev.preventDefault();
    if (busy) return;
    setGeneral('');
    const bad: Record<string, string> = {};
    for (const f of fields) {
      const x = v[f.key];
      if (
        (f.req || (e === 'moves' && f.key === 'toStore')) &&
        (x === undefined || x === null || String(x).trim() === '')
      )
        bad[f.key] = `${['option', 'ref', 'date'].includes(f.type) ? 'Choose' : 'Enter'} ${f.label.toLowerCase()}`;
      else if (f.type === 'pct' && x !== '' && x !== undefined && (x < 0 || x > 100))
        bad[f.key] = 'Enter a number from 0 to 100';
    }
    for (const [a, b] of [
      ['from', 'to'],
      ['start', 'finish'],
      ['start', 'due'],
    ])
      if (fields.find((f) => f.key === a)?.type === 'date' && v[a] && v[b] && String(v[b]) < String(v[a]))
        bad[b] = 'This date is before the start';
    if (order && !v.requisitionId && !v.exceptionReason?.trim())
      bad.exceptionReason = 'Choose an approved request, or give a reason';
    if (billing && !v.companyId) bad.company = 'Choose a company';
    show(bad);
    if (Object.keys(bad).length) return;
    const values: Record<string, any> = {};
    for (const f of fields) {
      const x = v[f.key] === undefined || v[f.key] === '' ? null : v[f.key];
      const key = f.type === 'ref' ? f.key + 'Id' : f.key;
      if (record ? x !== (record[key] ?? null) : x !== null) values[key] = x;
    }
    if (billing) values.companyId = v.companyId;
    if (order) {
      if (v.requisitionId) values.requisitionId = v.requisitionId;
      else values.exceptionReason = v.exceptionReason;
    }
    setBusy(true);
    try {
      const r = record
        ? Object.keys(values).length
          ? await edit(e, record._id, values, record.version)
          : record
        : await add(e, { ...fixed, ...sets, ...values });
      toast(`${cap(ent.one)} ${record ? 'saved' : 'added'}`);
      onDone(r);
    } catch (x) {
      const err = x as ApiError;
      const on = Object.fromEntries(Object.entries(err.fields ?? {}).map(([k, m]) => [k.replace(/Id$/, ''), m]));
      const seen = fields.some((f) => on[f.key]) || !!on.company;
      if (seen) show(on);
      if (!seen || Object.keys(on).length > 1) setGeneral(err.message);
    }
    setBusy(false);
  };
  return (
    <form onSubmit={submit} noValidate style={{ padding: 0 }}>
      {general && (
        <p role="alert" className="note" style={{ background: 'var(--redw)', marginBottom: 14 }}>
          <b>{general}</b>
        </p>
      )}
      <div className="grid">
        {billing && (
          <Input
            label="Company"
            value={v.companyId}
            error={errors.company}
            pairs={companies.map((r) => [r._id, r.name])}
            onChange={(x) => set({ ...v, companyId: x })}
          />
        )}
        {fields.map((f) => {
          const builder = !!f.ref && f.ref === ownKind[me.portal];
          const p = {
            label:
              (builder ? 'Builder' : f.label) +
              (f.type === 'money' ? ', ₹' : f.type === 'pct' ? ', %' : '') +
              (f.req || f.type === 'bool' || (e === 'moves' && f.key === 'toStore') ? '' : ' (optional)'),
            error: errors[f.key],
            onChange: (x: any) => {
              const from = f.key === 'order' ? sources.find((r) => r._id === x) : undefined;
              const who = ent.fields.find((y) => y.ref === 'contractors' || y.ref === 'suppliers');
              set({
                ...v,
                [f.key]: x,
                ...(from && who && from[who.key + 'Id'] && { [who.key]: from[who.key + 'Id'] }),
              });
            },
          };
          if (f.type === 'ref')
            return <Linked key={f.key} {...p} f={f} v={v[f.key]} name={record?.[f.key]} builder={builder} />;
          if (f.type === 'option') return <Choice key={f.key} {...p} e={e} f={f} v={v[f.key]} />;
          if (f.type === 'bool')
            return (
              <label key={f.key} className="row" style={{ minHeight: 38, alignSelf: 'end' }}>
                <input
                  type="checkbox"
                  className="tick"
                  checked={!!v[f.key]}
                  onChange={(x) => p.onChange(x.target.checked)}
                />
                {p.label}
              </label>
            );
          return (
            <Input
              key={f.key}
              {...p}
              full={f.type === 'long'}
              value={v[f.key]}
              type={
                f.type === 'long'
                  ? 'long'
                  : f.type === 'date'
                    ? 'date'
                    : ['money', 'num', 'pct'].includes(f.type)
                      ? 'number'
                      : 'text'
              }
            />
          );
        })}
        {order && (
          <>
            <Input
              label="Approved request"
              value={v.requisitionId}
              pairs={requests.map((r) => [r._id, `${r.no}, ${r.material}`])}
              onChange={(x) => set({ ...v, requisitionId: x })}
            />
            <Input
              label="Or the reason for ordering without one"
              value={v.exceptionReason}
              error={errors.exceptionReason}
              onChange={(x) => set({ ...v, exceptionReason: x })}
            />
          </>
        )}
      </div>
      <div className="row" style={{ marginTop: 16 }}>
        <button type="submit" className="btn primary" disabled={busy} aria-busy={busy || undefined}>
          {record ? 'Save changes' : `Add ${ent.one}`}
        </button>
        <Btn onClick={onCancel}>Cancel</Btn>
      </div>
    </form>
  );
}
/** The general form, or the special one a portal gives for this record type. */
export function AddForm({
  e,
  preset,
  start,
  onDone,
  onCancel,
}: {
  e: string;
  preset?: Filter;
  start?: Record<string, any>;
  onDone: (r?: Rec) => void;
  onCancel: () => void;
}) {
  const F = useApp().forms?.[e];
  return F ? (
    <F onDone={onDone} onCancel={onCancel} />
  ) : (
    <RecordForm e={e} preset={preset} start={start} onDone={onDone} onCancel={onCancel} />
  );
}
const useMayAdd = (e: string) => {
  const app = useApp();
  const id = screenFor(app, 'form', e);
  return (
    can(e, 'create') ||
    (!!app.forms?.[e] &&
      (e === 'grns' ? !!session().me?.permissions.goodsReceipt?.includes('create') : !!id && mayOpen(app.screens[id])))
  );
};

/** Asks for the reason or quantity a step needs, then takes it. */
function StepDialog({ e, r, s, onClose }: { e: string; r: Rec; s: Step; onClose: () => void }) {
  const [why, setWhy] = useState('');
  const [n, setN] = useState<number | ''>(r.claimed);
  const [err, setErr] = useState('');
  const count = e === 'measurements' && s.to === 'Approved';
  const less = count && +n < r.claimed;
  const run = async () => {
    if ((s.reason || less) && !why.trim()) return setErr('Enter a reason');
    await takeStep(e, r._id, s.to, why.trim(), count ? { accepted: +n } : undefined);
    toast(`${cap(entities[e].one)} is now ${s.to.toLowerCase()}`);
    onClose();
  };
  return (
    <Dialog title={`${s.label}?`} onClose={onClose}>
      {count && (
        <Input
          label={`Accepted quantity, ${r.unit}`}
          type="number"
          value={n}
          onChange={setN}
          hint={`The contractor claimed ${r.claimed}`}
        />
      )}
      {(!count || less) && (
        <Input
          label="Reason"
          type="long"
          value={why}
          onChange={setWhy}
          error={err}
          hint="Everyone who can see this record can read the reason."
        />
      )}
      <div className="row">
        <Btn kind={s.reason ? 'danger' : 'primary'} onClick={run}>
          {s.label}
        </Btn>
        <Btn onClick={onClose}>Cancel</Btn>
      </div>
    </Dialog>
  );
}
const asks = (e: string, s: Step) => s.reason || (e === 'measurements' && s.to === 'Approved');
/** Buttons for the steps this person can take next. The server sends them with each record. */
export function Actions({ e, r, small }: { e: string; r: Rec; small?: boolean }) {
  const [ask, setAsk] = useState<Step>();
  return (
    <>
      {(r.steps ?? []).map((s, i) => (
        <Btn
          key={s.label}
          kind={s.reason ? 'danger' : i === 0 && !small ? 'primary' : ''}
          onClick={async (ev) => {
            ev.stopPropagation();
            if (asks(e, s)) return setAsk(s);
            await takeStep(e, r._id, s.to);
            toast(`${cap(entities[e].one)} is now ${s.to.toLowerCase()}`);
          }}
        >
          {s.label}
        </Btn>
      ))}
      {ask && <StepDialog e={e} r={r} s={ask} onClose={() => setAsk(undefined)} />}
    </>
  );
}
export function Extra({ e, r, part }: { e: string; r: Rec; part: 'actions' | 'panel' }) {
  const C = useApp().extras?.[e]?.[part];
  return C ? <C r={r} /> : null;
}

/** Records that belong to another record: child list, its field, and the parent field it matches. */
const related: Record<string, [e: string, by: string, from: string, title: string][]> = {
  leads: [
    ['followups', 'lead', 'name', 'Follow-ups'],
    ['siteVisits', 'lead', 'name', 'Site visits'],
  ],
  clients: [
    ['clientInvoices', 'client', 'name', 'Invoices'],
    ['projects', 'client', 'name', 'Projects'],
    ['complaints', 'client', 'name', 'Complaints'],
  ],
  projects: [
    ['tasks', 'project', 'name', 'Tasks'],
    ['milestones', 'project', 'name', 'Milestones'],
  ],
  sites: [
    ['dailyReports', 'site', 'name', 'Daily reports'],
    ['workers', 'site', 'name', 'Workers'],
  ],
  tasks: [['allocations', 'task', 'title', 'Workers on this task']],
  workers: [
    ['workerDocs', 'worker', 'name', 'Documents'],
    ['payrollLines', 'worker', 'name', 'Wage slips'],
    ['advances', 'worker', 'name', 'Advances and deductions'],
  ],
  payrolls: [['payrollLines', 'run', 'no', 'Wage slips']],
  contractors: [
    ['workOrders', 'contractor', 'name', 'Work orders'],
    ['compliance', 'holder', 'name', 'Compliance documents'],
    ['raBills', 'contractor', 'name', 'RA bills'],
  ],
  workOrders: [
    ['workOrderItems', 'order', 'no', 'Items and rates'],
    ['measurements', 'order', 'no', 'Measurements'],
    ['raBills', 'order', 'no', 'RA bills'],
    ['amendments', 'order', 'no', 'Amendments'],
  ],
  materials: [
    ['stock', 'material', 'name', 'Stock'],
    ['moves', 'material', 'name', 'Movements'],
  ],
  suppliers: [
    ['orders', 'supplier', 'name', 'Purchase orders'],
    ['supplierInvoices', 'supplier', 'name', 'Invoices'],
  ],
  orders: [
    ['grns', 'order', 'no', 'Goods received'],
    ['supplierInvoices', 'order', 'no', 'Invoices'],
    ['disputes', 'order', 'no', 'Returns and disputes'],
    ['dispatches', 'order', 'no', 'Loads'],
  ],
  rfqs: [['quotations', 'rfq', 'no', 'Quotations']],
  equipment: [
    ['meterLogs', 'machine', 'code', 'Meter and fuel'],
    ['maintenance', 'machine', 'code', 'Service jobs'],
    ['breakdowns', 'machine', 'code', 'Breakdowns'],
  ],
  tenants: [
    ['planInvoices', 'company', 'name', 'Invoices'],
    ['tickets', 'company', 'name', 'Support tickets'],
    ['usage', 'company', 'name', 'Usage'],
  ],
  boqItems: [
    ['rateParts', 'item', 'item', 'Rate build-up'],
    ['mbook', 'item', 'item', 'Measurements'],
  ],
  contractorProjects: [['workOrders', 'project', 'name', 'Work orders']],
  cameras: [['alerts', 'camera', 'name', 'Alerts']],
};
const Related = ({ e, f, title, parent }: { e: string; f: Filter; title: string; parent: Rec }) => {
  const list = useRows(e, f);
  const [adding, setAdding] = useState(false);
  const mayAdd = can(e, 'create') && e === 'workOrderItems' && parent.status === 'In progress';
  const app = useApp();
  const cols = entities[e].fields
    .filter((x) => !(x.key in f) && x.type !== 'long')
    .filter((x, i, l) => i < 4 || x.type === 'status' || x === l.find((y) => y.type === 'money'));
  const to = screenFor(app, 'detail', e);
  return (
    <Pane
      flush
      title={title}
      actions={
        mayAdd && (
          <Btn icon="plus" onClick={() => setAdding(true)}>
            Add {entities[e].one}
          </Btn>
        )
      }
    >
      {adding && (
        <Dialog drawer title={`Add ${entities[e].one}`} onClose={() => setAdding(false)}>
          <AddForm e={e} preset={f} onCancel={() => setAdding(false)} onDone={() => setAdding(false)} />
        </Dialog>
      )}
      {list.length ? (
        <div className="scroll">
          <table>
            <thead>
              <tr>
                {cols.map((c) => (
                  <th key={c.key} className={['money', 'num'].includes(c.type) ? 'right' : ''}>
                    {c.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {list.map((r) => (
                <tr key={r._id}>
                  {cols.map((c, i) => (
                    <td key={c.key} className={['money', 'num'].includes(c.type) ? 'right nowrap' : ''}>
                      {i === 0 && to ? (
                        <Link className="link" to={screenPath(to, r._id)}>
                          {cell(r, c)}
                        </Link>
                      ) : (
                        cell(r, c)
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="pad muted">Nothing here yet.</p>
      )}
    </Pane>
  );
};

type Entry = {
  at: string;
  who: string;
  what: string;
  note: string | null;
  before?: Record<string, any> | null;
  after?: Record<string, any> | null;
};
function Changes({ e, x }: { e: string; x: Entry }) {
  if (x.what !== 'Edited' || !x.after) return null;
  const f = entities[e].fields.filter((y) => y.key in x.after! || y.key in (x.before ?? {}));
  return (
    <>
      {f.slice(0, 6).map((y) => (
        <div key={y.key} className="small">
          {y.label}: {plain(x.before?.[y.key], y)} to {plain(x.after?.[y.key], y)}
        </div>
      ))}
    </>
  );
}
function History({ e, r }: { e: string; r: Rec }) {
  const { data, error } = useGet<{ data: Entry[] }>(`${pathOf(e)}/${r._id}/history`);
  const [text, setText] = useState('');
  const post = async () => {
    if (!text.trim()) return;
    await api('POST', `${pathOf(e)}/${r._id}/comments`, { text: text.trim() });
    setText('');
    refresh();
  };
  return (
    <Pane title="History">
      <div className="row" style={{ marginBottom: 12 }}>
        <input
          className="input"
          aria-label="Write a comment"
          placeholder="Write a comment"
          value={text}
          onChange={(ev) => setText(ev.target.value)}
          onKeyDown={(ev) => {
            if (ev.key === 'Enter') {
              ev.preventDefault();
              post().catch((x: Error) => toast(x.message, true));
            }
          }}
        />
        <Btn onClick={post}>Post</Btn>
      </div>
      {(data?.data ?? []).map((l, i) => (
        <div key={i} className="row" style={{ alignItems: 'flex-start', padding: '8px 0' }}>
          <Avatar>{initials(l.who ?? '')}</Avatar>
          <div style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
            <b>{l.what}</b>
            <div className="small muted">
              {l.who}, {day(l.at)}
            </div>
            {l.note && <p>{l.note}</p>}
            <Changes e={e} x={l} />
          </div>
        </div>
      ))}
      {data && !data.data.length && <p className="muted">Changes and comments will show here.</p>}
      {error && <p className="muted">{error}</p>}
    </Pane>
  );
}
export function RecordBody({ e, r, narrow }: { e: string; r: Rec; narrow?: boolean }) {
  const ent = entities[e];
  const real = !!ent.label; // lists with their own address have no history or files
  const facts = ent.fields.filter((f) => !['long', 'status'].includes(f.type) && f !== ent.fields[0]);
  const longs = ent.fields.filter((f) => f.type === 'long' && r[f.key]);
  const side = (
    <div className={`col ${narrow ? '' : 'fix'}`}>
      {longs.map((f) => (
        <Pane key={f.key} title={f.label}>
          <p style={{ whiteSpace: 'pre-wrap' }}>{r[f.key]}</p>
        </Pane>
      ))}
      {real && <Files e={e} id={r._id} />}
      {real && <History e={e} r={r} />}
    </div>
  );
  const main = (
    <div className="col wide">
      <Pane title="Details">
        <dl
          style={{
            display: 'grid',
            gridTemplateColumns: `repeat(auto-fit,minmax(${narrow ? 200 : 260}px,1fr))`,
            columnGap: 32,
          }}
        >
          {facts
            .filter((f) => f.key in r)
            .map((f) => (
              <div className="kv" key={f.key}>
                <dt>{f.label}</dt>
                <dd>{plain(r[f.key], f)}</dd>
              </div>
            ))}
        </dl>
      </Pane>
      <Extra e={e} r={r} part="panel" />
      {!narrow &&
        (related[e] ?? [])
          .filter(([c]) => can(c, 'view'))
          .map(([c, by, from, title]) => <Related key={c + by} e={c} f={{ [by]: r[from] }} title={title} parent={r} />)}
    </div>
  );
  return narrow ? (
    <>
      {main}
      {side}
    </>
  ) : (
    <div className="split">
      {main}
      {side}
    </div>
  );
}

export function RecordDrawer({ e, id, onClose }: { e: string; id: string; onClose: () => void }) {
  const r = useRows(e).find((x) => x._id === id);
  const [editing, setEdit] = useState(false);
  if (!r) return null;
  return (
    <Dialog drawer title={String(plain(r[entities[e].fields[0].key], entities[e].fields[0]))} onClose={onClose}>
      {editing ? (
        <RecordForm e={e} record={r} onDone={() => setEdit(false)} onCancel={() => setEdit(false)} />
      ) : (
        <>
          <div className="row wrap">
            {r.status && <Chip>{r.status}</Chip>}
            <Actions e={e} r={r} />
            <Extra e={e} r={r} part="actions" />
            {can(e, 'edit') && <Btn onClick={() => setEdit(true)}>Edit</Btn>}
          </div>
          <RecordBody e={e} r={r} narrow />
        </>
      )}
    </Dialog>
  );
}

const order = (a: any, b: any) =>
  a === b
    ? 0
    : a === null || a === undefined
      ? 1
      : b === null || b === undefined
        ? -1
        : typeof a === 'number'
          ? a - b
          : String(a).localeCompare(String(b), 'en', { numeric: true });
export function RecordList({
  e,
  f,
  cols,
  sum,
  readOnly,
  title,
}: {
  e: string;
  f?: Filter;
  cols?: string;
  sum?: string[];
  readOnly?: boolean;
  title: string;
}) {
  const app = useApp();
  const nav = useNavigate();
  const ent = entities[e];
  const all = useRows(e, f);
  const [q, setQ] = useState('');
  const [tab, setTab] = useState('All');
  const [sort, setSort] = useState<[string, 1 | -1]>();
  const [open, setOpen] = useState<string>();
  const [adding, setAdding] = useState(false);
  const [page, setPage] = useState(0);
  const fields = cols
    ? cols.split(',').flatMap((c) => ent.fields.find((x) => x.key === c) ?? [])
    : ent.fields.filter((x) => !(f && typeof f[x.key] === 'string'));
  const statuses = useMemo(() => [...new Set(all.map((r) => r.status).filter(Boolean))], [all]);
  const at = statuses.includes(tab) ? tab : 'All';
  const mayAdd = useMayAdd(e) && !readOnly;
  const shown = useMemo(() => {
    const s = q.toLowerCase();
    const l = all.filter(
      (r) =>
        (at === 'All' || r.status === at) &&
        (!s || ent.fields.some((x) => plain(r[x.key], x).toLowerCase().includes(s))),
    );
    return sort ? [...l].sort((a, b) => order(a[sort[0]], b[sort[0]]) * sort[1]) : l;
  }, [all, q, at, sort, ent]);
  const target = screenFor(app, 'detail', e, f),
    detail = target && mayOpen(app.screens[target]) ? target : undefined,
    form = screenFor(app, 'form', e, f),
    size = 25,
    view = shown.slice(page * size, page * size + size);
  const right = (x: Field) => ['money', 'num'].includes(x.type);
  return (
    <>
      <div className="row between wrap">
        <div className="row wrap">
          <input
            className="input"
            style={{ width: 260 }}
            type="search"
            aria-label={`Search ${title.toLowerCase()}`}
            placeholder="Search this list"
            value={q}
            onChange={(ev) => {
              setQ(ev.target.value);
              setPage(0);
            }}
          />
          {statuses.length > 1 && (
            <Tabs
              value={at}
              options={['All', ...statuses]}
              onChange={(t) => {
                setTab(t);
                setPage(0);
              }}
            />
          )}
        </div>
        <div className="row">
          <Btn
            icon="download"
            onClick={() =>
              csv(
                title,
                fields.map((x) => x.label),
                shown.map((r) => fields.map((x) => r[x.key] ?? '')),
              )
            }
          >
            Export
          </Btn>
          {mayAdd && (
            <Btn kind="primary" icon="plus" onClick={() => (form ? nav(screenPath(form)) : setAdding(true))}>
              Add {ent.one}
            </Btn>
          )}
        </div>
      </div>
      <Pane flush>
        {view.length ? (
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  {fields.map((x) => (
                    <th
                      key={x.key}
                      className={right(x) ? 'right' : ''}
                      aria-sort={sort?.[0] === x.key ? (sort[1] === 1 ? 'ascending' : 'descending') : undefined}
                    >
                      <button
                        onClick={() => setSort(sort?.[0] === x.key ? [x.key, sort[1] === 1 ? -1 : 1] : [x.key, 1])}
                      >
                        {x.label}
                        {sort?.[0] === x.key ? (sort[1] === 1 ? ' ↑' : ' ↓') : ''}
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {view.map((r) => (
                  <tr key={r._id}>
                    {fields.map((x, i) => (
                      <td key={x.key} className={right(x) ? 'right nowrap' : x.type === 'date' ? 'nowrap' : ''}>
                        {i === 0 ? (
                          detail ? (
                            <Link className="link" to={screenPath(detail, r._id)}>
                              {plain(r[x.key], x)}
                            </Link>
                          ) : (
                            <button className="link" onClick={() => setOpen(r._id)}>
                              {plain(r[x.key], x)}
                            </button>
                          )
                        ) : (
                          cell(r, x)
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
                {sum && (
                  <tr className="total">
                    {fields.map((x, i) => (
                      <td key={x.key} className={right(x) ? 'right nowrap' : ''}>
                        {i === 0
                          ? 'Total'
                          : sum.includes(x.key)
                            ? plain(
                                shown.reduce((n, r) => n + (+r[x.key] || 0), 0),
                                x,
                              )
                            : ''}
                      </td>
                    ))}
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty">
            <b>{q || at !== 'All' ? 'Nothing matches this search' : `No ${title.toLowerCase()} yet`}</b>
            <p>
              {q || at !== 'All'
                ? 'Try another word or show all records.'
                : mayAdd
                  ? `Add the first ${ent.one} to get started.`
                  : 'New entries will show here.'}
            </p>
            {(q || at !== 'All') && (
              <Btn
                onClick={() => {
                  setQ('');
                  setTab('All');
                }}
              >
                Show all
              </Btn>
            )}
          </div>
        )}
      </Pane>
      <div className="row between muted small">
        <span>
          {shown.length} of {all.length} shown
        </span>
        {shown.length > size && (
          <span className="row">
            <Btn disabled={!page} onClick={() => setPage(page - 1)}>
              Previous
            </Btn>
            <Btn disabled={(page + 1) * size >= shown.length} onClick={() => setPage(page + 1)}>
              Next
            </Btn>
          </span>
        )}
      </div>
      {open && <RecordDrawer e={e} id={open} onClose={() => setOpen(undefined)} />}
      {adding && (
        <Dialog drawer title={`Add ${ent.one}`} onClose={() => setAdding(false)}>
          <AddForm e={e} preset={f} onCancel={() => setAdding(false)} onDone={() => setAdding(false)} />
        </Dialog>
      )}
    </>
  );
}

export function RecordBoard({ e, lanes, f }: { e: string; lanes: string[]; f?: Filter }) {
  const all = useRows(e, f);
  const app = useApp();
  const ent = entities[e];
  const [open, setOpen] = useState<string>();
  const [over, setOver] = useState('');
  const [ask, setAsk] = useState<{ r: Rec; s: Step }>();
  const mayAdd = useMayAdd(e);
  const drop = async (id: string, lane: string) => {
    const r = all.find((x) => x._id === id);
    if (!r || r.status === lane) return;
    const s = r.steps?.find((x) => x.to === lane);
    if (!s)
      return toast(`${cap(ent.one)} cannot go from ${String(r.status).toLowerCase()} to ${lane.toLowerCase()}`, true);
    if (asks(e, s)) return setAsk({ r, s });
    await takeStep(e, id, lane).catch((x: Error) => toast(x.message, true));
  };
  const [adding, setAdding] = useState(false);
  const detail = screenFor(app, 'detail', e);
  const [head, ...rest] = ent.fields.filter((x) => x.type !== 'status');
  const facts = rest.filter((x) => x.type !== 'long' && !(f && x.key in f)).slice(0, 4);
  const money = rest.find((x) => x.type === 'money');
  return (
    <>
      <div className="row between">
        <span className="muted">Drag a card to another column, or use its buttons.</span>
        {mayAdd && (
          <Btn kind="primary" icon="plus" onClick={() => setAdding(true)}>
            Add {ent.one}
          </Btn>
        )}
      </div>
      {ask && <StepDialog e={e} r={ask.r} s={ask.s} onClose={() => setAsk(undefined)} />}
      <div className="board">
        {lanes.map((lane) => {
          const list = all.filter((r) => r.status === lane);
          return (
            <section
              key={lane}
              className={`lane ${over === lane ? 'over' : ''}`}
              onDragOver={(ev) => {
                ev.preventDefault();
                setOver(lane);
              }}
              onDragLeave={() => setOver('')}
              onDrop={(ev) => {
                setOver('');
                void drop(ev.dataTransfer.getData('text'), lane);
              }}
            >
              <header>
                <h2>{lane}</h2>
                <span className="muted">
                  {list.length}
                  {money && list.length > 0 ? `, ${short(list.reduce((n, r) => n + r[money.key], 0))}` : ''}
                </span>
              </header>
              {list.map((r) => (
                <article
                  key={r._id}
                  className="card"
                  draggable
                  onDragStart={(ev) => ev.dataTransfer.setData('text', r._id)}
                >
                  {detail ? (
                    <Link className="link" to={screenPath(detail, r._id)}>
                      {r[head.key]}
                    </Link>
                  ) : (
                    <button className="link" onClick={() => setOpen(r._id)}>
                      {r[head.key]}
                    </button>
                  )}
                  {facts.map((x) => (
                    <span key={x.key} className="small">
                      <span className="muted">{x.label}: </span>
                      {plain(r[x.key], x)}
                    </span>
                  ))}
                  <div className="row wrap" style={{ gap: 8 }}>
                    <Actions e={e} r={r} small />
                  </div>
                </article>
              ))}
            </section>
          );
        })}
      </div>
      {open && <RecordDrawer e={e} id={open} onClose={() => setOpen(undefined)} />}
      {adding && (
        <Dialog drawer title={`Add ${ent.one}`} onClose={() => setAdding(false)}>
          <AddForm e={e} preset={f} onCancel={() => setAdding(false)} onDone={() => setAdding(false)} />
        </Dialog>
      )}
    </>
  );
}
