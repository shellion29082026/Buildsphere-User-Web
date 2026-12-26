import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  acceptInvite,
  add,
  ApiError,
  can,
  catalogue,
  confirmCode,
  entities,
  forgot as askReset,
  register,
  resetPassword,
  saveSettings,
  sendCode,
  signIn,
  useMe,
  useRows,
  useSession,
  useSettings,
  type Rec,
} from '@buildsphere/data';
import { mayOpen, screenFor, screenName, screenPath, useApp, type Spec } from './app-context';
import { HBars, Tower } from './art';
import { cap, csv, inr, num, plain, short, day } from './format';
import { Btn, Chip, Dialog, Figs, Head, Input, Mark, Pane, Table, toast } from './kit';
import { Actions, AddForm, Extra, RecordBoard, RecordBody, RecordForm, RecordList } from './records';

function DetailScreen({ s, id }: { s: Spec & { k: 'detail' | 'edit' }; id: string }) {
  const { id: rec } = useParams();
  const app = useApp();
  const nav = useNavigate();
  const [editing, setEditing] = useState(false);
  const list = useRows(s.e, s.f);
  const r = rec ? list.find((x) => x._id === rec) : list[0];
  const ent = entities[s.e];
  const near = screenFor(app, 'list', s.e) ?? screenFor(app, 'board', s.e);
  const back = near && mayOpen(app.screens[near]) ? near : undefined;
  if (!r)
    return (
      <Pane>
        <div className="empty">
          <b>{rec ? `This ${ent.one} was not found` : `No ${ent.one} yet`}</b>
          <p>{rec ? 'It may have been removed, or you may not have access.' : 'It will show here once it is added.'}</p>
          {back && (
            <Link className="btn" to={screenPath(back)}>
              Go to {screenName(back).toLowerCase()}
            </Link>
          )}
        </div>
      </Pane>
    );
  const [a, b] = ent.fields;
  const title = String(plain(r[a.key], a));
  const named =
    ['no', 'code', 'item'].includes(a.key) && !['status', 'date'].includes(b.type)
      ? `${title}, ${plain(r[b.key], b)}`
      : title;
  const done = () => {
    const d = screenFor(app, 'detail', s.e);
    if (s.k === 'edit' && d) nav(screenPath(d, r._id));
  };
  if (s.k === 'edit')
    return (
      <>
        <Head title={`Edit ${title}`} sub={s.sub} />
        <Pane>
          <RecordForm key={r._id} e={s.e} record={r} onDone={done} onCancel={done} />
        </Pane>
      </>
    );
  const edit = screenFor(app, 'edit', s.e);
  return (
    <>
      {back && (
        <Link className="link" style={{ alignSelf: 'flex-start' }} to={screenPath(back)}>
          Back to {screenName(back).toLowerCase()}
        </Link>
      )}
      <Head title={named} sub={s.sub ?? screenName(id)}>
        {r.status && <Chip>{r.status}</Chip>}
        {!can(s.e, 'edit') ? null : edit ? (
          <Link className="btn" to={screenPath(edit, r._id)}>
            Edit
          </Link>
        ) : (
          <Btn onClick={() => setEditing(true)}>Edit</Btn>
        )}
        <Extra e={s.e} r={r} part="actions" />
        <Actions e={s.e} r={r} />
      </Head>
      <RecordBody e={s.e} r={r} />
      {editing && (
        <Dialog drawer title={`Edit ${title}`} onClose={() => setEditing(false)}>
          <RecordForm e={s.e} record={r} onDone={() => setEditing(false)} onCancel={() => setEditing(false)} />
        </Dialog>
      )}
    </>
  );
}
function FormScreen({ s, title }: { s: Spec & { k: 'form' }; title: string }) {
  const start = (useLocation().state as { values?: Record<string, any> } | null)?.values;
  const app = useApp();
  const nav = useNavigate();
  const back = screenFor(app, 'list', s.e, s.f) ?? screenFor(app, 'board', s.e);
  return (
    <>
      <Head title={title} sub={s.sub} />
      <Pane>
        <AddForm
          e={s.e}
          preset={s.f}
          start={start}
          onCancel={() => nav(back ? screenPath(back) : '/')}
          onDone={(r) => {
            const d = screenFor(app, 'detail', s.e);
            nav(d && r?._id ? screenPath(d, r._id) : back ? screenPath(back) : '/');
          }}
        />
      </Pane>
    </>
  );
}
export type SettingField = { key: string; label: string; type: string; def: string };
/** "Label=default", "Label=default:date", "Label=on:switch" or "Label=default:a/b/c" for choices. */
const parse = (s: string): SettingField[] =>
  s.split('|').map((x) => {
    const [l, r = ''] = x.split('=');
    const i = r.lastIndexOf(':');
    const hasType = i >= 0 && !/^\d\d$/.test(r.slice(i + 1));
    return { key: l, label: l, def: hasType ? r.slice(0, i) : r, type: hasType ? r.slice(i + 1) : 'text' };
  });
function SettingsScreen({ s, title }: { s: Spec & { k: 'settings' }; title: string }) {
  const saved = useSettings(s.key);
  const [v, set] = useState<Record<string, any>>({});
  const get = (f: SettingField) => v[f.key] ?? saved[f.key] ?? f.def;
  const dirty = Object.keys(v).length;
  return (
    <form className="col" onSubmit={(e) => e.preventDefault()}>
      <Head title={title} sub={s.sub}>
        <Btn
          kind="primary"
          disabled={!dirty}
          onClick={async () => {
            await saveSettings(s.key, v);
            set({});
            toast('Settings saved');
          }}
        >
          Save changes
        </Btn>
      </Head>
      {s.sections.map(([t, f]) => (
        <Pane key={t} title={t}>
          <div className="grid">
            {parse(f).map((x) =>
              x.type === 'switch' ? (
                <label key={x.key} className="row" style={{ minHeight: 38 }}>
                  <input
                    type="checkbox"
                    className="tick"
                    checked={get(x) === 'on'}
                    onChange={(e) => set({ ...v, [x.key]: e.target.checked ? 'on' : 'off' })}
                  />
                  {x.label}
                </label>
              ) : (
                <Input
                  key={x.key}
                  label={x.label}
                  value={get(x)}
                  onChange={(y) => set({ ...v, [x.key]: y })}
                  type={['date', 'number', 'long', 'email', 'tel', 'time'].includes(x.type) ? x.type : 'text'}
                  options={x.type.includes('/') ? x.type.split('/') : undefined}
                  full={x.type === 'long'}
                />
              ),
            )}
          </div>
        </Pane>
      ))}
    </form>
  );
}
function ReportScreen({ s, title }: { s: Spec & { k: 'report' }; title: string }) {
  const all = useRows(s.e, s.f);
  const ent = entities[s.e];
  const groups = ent.fields.filter((f) => ['option', 'status', 'ref'].includes(f.type) || f.key === s.by);
  const [by, setBy] = useState(s.by);
  const val = ent.fields.find((f) => f.key === s.val)!;
  const fmt =
    val.type === 'money' ? short : (n: number) => (val.type === 'pct' ? `${Math.round(n)}%` : num(+n.toFixed(2)));
  const avg = val.type === 'pct';
  const map = new Map<string, number[]>();
  for (const r of all) map.set(r[by] ?? 'Not set', [...(map.get(r[by] ?? 'Not set') ?? []), +r[s.val] || 0]);
  const list = [...map]
    .map(([k, v]): [string, number, number] => [k, v.reduce((a, b) => a + b, 0) / (avg ? v.length : 1), v.length])
    .sort((a, b) => b[1] - a[1]);
  const total = list.reduce((n, x) => n + x[1], 0) / (avg ? list.length || 1 : 1);
  return (
    <>
      <Head title={title} sub={s.sub}>
        <Btn icon="print" onClick={() => window.print()}>
          Print
        </Btn>
        <Btn
          icon="download"
          onClick={() => csv(title, [groups.find((g) => g.key === by)!.label, val.label, 'Records'], list)}
        >
          Export
        </Btn>
      </Head>
      <Figs
        items={[
          [avg ? `Average ${val.label.toLowerCase()}` : `Total ${val.label.toLowerCase()}`, fmt(total)],
          ['Records', num(all.length)],
          ['Highest', list[0]?.[0] ?? 'None', list[0] && fmt(list[0][1])],
        ]}
      />
      <div className="split">
        <Pane
          className="wide"
          title={`${val.label} by ${groups.find((g) => g.key === by)!.label.toLowerCase()}`}
          actions={
            <Input
              label="Group by"
              value={groups.find((g) => g.key === by)!.label}
              options={groups.map((g) => g.label)}
              onChange={(l) => {
                const g = groups.find((x) => x.label === l);
                if (g) setBy(g.key);
              }}
            />
          }
        >
          {list.length ? (
            <HBars items={list.map(([a, b]) => [a, b])} fmt={fmt} />
          ) : (
            <p className="muted">Nothing to show yet.</p>
          )}
        </Pane>
        <Pane flush title="Figures">
          <Table
            head={['Group', `>${val.label}`, '>Records']}
            rows={list.map(([a, b, c]) => [a, val.type === 'money' ? inr(b) : fmt(b), c])}
            total={['Total', val.type === 'money' ? inr(total) : fmt(total), all.length]}
          />
        </Pane>
      </div>
    </>
  );
}
/** Messages between a client and the project team. The team opens it from the client's record. */
export function Thread({ client }: { client?: Rec }) {
  const me = useMe();
  const list = useRows('messages').filter((m) => !client || m.clientId === client._id);
  const [text, set] = useState('');
  const seq = [...list].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const send = async () => {
    if (!text.trim()) return;
    await add('messages', { text: text.trim(), from: me.user.name, ...(client && { clientId: client._id }) });
    set('');
  };
  return (
    <>
      <div className="col" aria-live="polite">
        {seq.map((m) => (
          <div key={m._id} className={`msg ${m.from === me.user.name ? 'mine' : ''}`}>
            <b>{m.from}</b>{' '}
            <span className="small muted">
              {day(m.date)}, {m.time}
            </span>
            <p>{m.text}</p>
          </div>
        ))}
        {!seq.length && <p className="muted">No messages yet.</p>}
      </div>
      {can('messages', 'create') && (
        <div className="row" style={{ marginTop: 20 }}>
          <input
            className="input"
            aria-label="Write a message"
            placeholder="Write a message"
            value={text}
            onChange={(e) => set(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') send().catch((x: Error) => toast(x.message, true));
            }}
          />
          <Btn kind="primary" onClick={send}>
            Send
          </Btn>
        </div>
      )}
    </>
  );
}
const ThreadScreen = ({ s, title }: { s: Spec & { k: 'thread' }; title: string }) => (
  <>
    <Head title={title} sub={s.sub} />
    <Pane>
      <Thread />
    </Pane>
  </>
);
type Go = { codeToken?: string; identifier?: string; from?: string; note?: string };
function AuthScreen({ s, title }: { s: Spec & { k: 'auth' }; title: string }) {
  const app = useApp();
  const nav = useNavigate();
  const passed = (useLocation().state ?? {}) as Go;
  const [params] = useSearchParams();
  const { status } = useSession();
  const [v, set] = useState<Record<string, string>>({ id: passed.identifier ?? '', code: params.get('code') ?? '' });
  const [err, setErr] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState('');
  const [codeToken, setCodeToken] = useState(passed.codeToken);
  const [sent, setSent] = useState(!!passed.identifier);
  const [busy, setBusy] = useState(false);
  const find = (step: string) => Object.entries(app.screens).find(([, x]) => x.k === 'auth' && x.step === step)?.[0];
  const link = {
    otp: find('otp'),
    forgot: find('forgot'),
    reg: find('register') ?? find('invite'),
    sign: find('signin'),
  };
  const home = passed.from && passed.from !== '/' ? passed.from : screenPath(app.home);
  useEffect(() => {
    if (status === 'in' && !busy) nav(home, { replace: true });
  }, [status, busy]);
  // "code" is the short code from a phone, "key" the long one from an email.
  const stage = codeToken ? 'code' : s.step === 'otp' && sent ? 'code' : s.step === 'forgot' && sent ? 'reset' : s.step;
  const id: [string, string, string] = ['id', 'Email or mobile number', 'text'];
  const fields: Record<string, [key: string, label: string, type: string][]> = {
    signin: [id, ['pass', 'Password', 'password']],
    otp: [id],
    code: [['code', '6 digit code', 'text']],
    forgot: [id],
    reset: [
      ['code', 'Code from the message', 'text'],
      ['pass', 'New password', 'password'],
    ],
    invite: [
      ['code', 'Code from your invitation', 'text'],
      ['name', 'Your name', 'text'],
      ['pass', 'Choose a password', 'password'],
    ],
    register: [
      ['company', 'Company name', 'text'],
      ['name', 'Your name', 'text'],
      ['phone', 'Mobile number', 'tel'],
      ['email', 'Email (optional)', 'email'],
      ['city', 'City', 'text'],
      ['pass', 'Choose a password', 'password'],
    ],
  };
  const words: Record<string, string> = {
    signin: 'Sign in',
    otp: 'Send code',
    code: 'Confirm code',
    forgot: 'Send reset code',
    reset: 'Save and sign in',
    invite: 'Join',
    register: 'Continue',
  };
  const run = async () => {
    const g = (k: string) => (v[k] ?? '').trim();
    switch (stage) {
      case 'signin':
        return signIn(g('id'), v.pass);
      case 'otp':
        await sendCode(g('id'));
        return void setSent(true);
      case 'code':
        return confirmCode(g('code'), codeToken ? { codeToken } : { identifier: g('id') });
      case 'forgot':
        await askReset(g('id'));
        return void setSent(true);
      case 'reset':
        return resetPassword(g('code'), v.pass);
      case 'invite':
        return acceptInvite(g('code'), g('name'), v.pass);
      case 'register':
        await register({
          kind: app.key,
          company: g('company'),
          name: g('name'),
          phone: g('phone'),
          city: g('city'),
          password: v.pass,
          ...(g('email') && { email: g('email') }),
        });
        return void nav(screenPath(link.otp!), { state: { identifier: g('phone') } });
    }
  };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const bad: Record<string, string> = {};
    for (const [k, l] of fields[stage])
      if (!l.includes('optional') && !v[k]?.trim()) bad[k] = `Enter ${l.toLowerCase()}`;
    if (stage === 'code' && v.code && !/^\d{6}$/.test(v.code.trim())) bad.code = 'The code has 6 digits';
    if (['invite', 'reset', 'register'].includes(stage) && v.pass && v.pass.length < 10)
      bad.pass = 'Use at least 10 characters';
    setErr(bad);
    setProblem('');
    if (Object.keys(bad).length) return;
    setBusy(true);
    try {
      const more = await run();
      if (more) {
        setCodeToken(more.codeToken);
        set({ ...v, code: '' });
      }
    } catch (x) {
      const f = (x as ApiError).fields ?? {};
      if (f.password) setErr({ pass: f.password });
      else setProblem((x as Error).message);
    }
    setBusy(false);
  };
  return (
    <div className="auth">
      <div className="art">
        <span className="logo">
          <Mark />
          BuildSphere
        </span>
        <p className="big">{app.pitch}</p>
        <div className="pic">
          <Tower w={480} h={460} pct={58} />
        </div>
      </div>
      <form key={stage} className="box" onSubmit={submit} noValidate>
        <h1>{stage === 'code' ? 'Enter the code' : stage === 'reset' ? 'Choose a new password' : title}</h1>
        {stage === 'code' ? (
          <p className="muted">
            {codeToken
              ? 'Your password is correct. We also sent a code to your phone or email.'
              : `If an account exists for ${v.id}, a code is on its way.`}
          </p>
        ) : stage === 'reset' ? (
          <p className="muted">If an account exists for {v.id}, a message with a code is on its way.</p>
        ) : (
          s.sub && <p className="muted">{s.sub}</p>
        )}
        {problem && (
          <p role="alert" className="note" style={{ background: 'var(--redw)' }}>
            <b>{problem}</b>
          </p>
        )}
        {fields[stage].map(([k, l, t]) => (
          <Input key={k} label={l} type={t} value={v[k]} error={err[k]} onChange={(x) => set({ ...v, [k]: x })} />
        ))}
        <button type="submit" className="btn primary" disabled={busy} aria-busy={busy || undefined}>
          {words[stage]}
        </button>
        {stage === 'signin' && (
          <div className="row between wrap">
            {link.otp && (
              <Link className="link" to={screenPath(link.otp)}>
                Sign in with a code
              </Link>
            )}
            {link.forgot && (
              <Link className="link" to={screenPath(link.forgot)}>
                Forgot password
              </Link>
            )}
            {link.reg && (
              <Link className="link" to={screenPath(link.reg)}>
                {screenName(link.reg)}
              </Link>
            )}
          </div>
        )}
        {stage === 'code' && (
          <button
            type="button"
            className="link"
            onClick={() => {
              setCodeToken(undefined);
              setSent(false);
              if (s.step !== 'otp') set({});
            }}
          >
            Start again
          </button>
        )}
        {s.step !== 'signin' && link.sign && (
          <Link className="link" to={screenPath(link.sign)}>
            Back to sign in
          </Link>
        )}
      </form>
    </div>
  );
}
export function ScreenView({ id, s }: { id: string; s: Spec }) {
  const title = s.title ?? screenName(id);
  switch (s.k) {
    case 'list':
      return (
        <>
          <Head title={title} sub={s.sub} />
          <RecordList key={id} {...s} title={title} />
        </>
      );
    case 'detail':
    case 'edit':
      return <DetailScreen key={id} s={s} id={id} />;
    case 'form':
      return <FormScreen key={id} s={s} title={title} />;
    case 'board':
      return (
        <>
          <Head title={title} sub={s.sub} />
          <RecordBoard key={id} {...s} />
        </>
      );
    case 'settings':
      return <SettingsScreen key={id} s={s} title={title} />;
    case 'report':
      return <ReportScreen key={id} s={s} title={title} />;
    case 'thread':
      return <ThreadScreen key={id} s={s} title={title} />;
    case 'auth':
      return <AuthScreen key={id} s={s} title={title} />;
    case 'page':
      return <s.C key={id} />;
  }
}
/** Index of every screen in this app. */
export function AllScreens() {
  const app = useApp();
  const [q, set] = useState('');
  const all = Object.keys(app.screens).filter((i) => app.screens[i].k !== 'auth' && mayOpen(app.screens[i]));
  const ids = all.filter((i) => (screenName(i) + i).toLowerCase().includes(q.toLowerCase()));
  const groups = [...new Set(ids.map((i) => catalogue[i][2]))];
  return (
    <>
      <Head title="All screens" sub={`${all.length} screens you can open`}>
        <input
          className="input"
          style={{ width: 240 }}
          type="search"
          aria-label="Find a screen"
          placeholder="Find a screen"
          value={q}
          onChange={(e) => set(e.target.value)}
        />
      </Head>
      <div style={{ columns: '300px', columnGap: 24 }}>
        {groups.map((g) => (
          <div key={g} style={{ breakInside: 'avoid', marginBottom: 20 }}>
            <h2 style={{ marginBottom: 6 }}>{cap(g)}</h2>
            {ids
              .filter((i) => catalogue[i][2] === g)
              .map((i) => (
                <div key={i} className="kv">
                  <Link className="link" to={screenPath(i)}>
                    {screenName(i)}
                  </Link>
                  <span className="small muted nowrap">{i}</span>
                </div>
              ))}
          </div>
        ))}
      </div>
    </>
  );
}
