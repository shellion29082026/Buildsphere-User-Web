import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { orgName, step, useMe, useRows, type Rec } from '@buildsphere/data';
import {
  Bar,
  Btn,
  Chip,
  day,
  daysBetween,
  Dialog,
  Figs,
  Files,
  greeting,
  Head,
  Input,
  inr,
  KV,
  Pane,
  Picture,
  Preview,
  screenPath,
  short,
  sum,
  Table,
  toast,
  TODAY,
  Tower,
  useFiles,
} from '@buildsphere/ui';

export { Notifications as Notices } from '@buildsphere/ui';
const KEY = 'buildsphere-client-project';
const remember = (id: string) => {
  try {
    sessionStorage.setItem(KEY, id);
  } catch {
    /* the first project is shown instead */
  }
};
const chosen = () => {
  try {
    return sessionStorage.getItem(KEY);
  } catch {
    return null;
  }
};
/** The project on screen. Clients with several projects can change it on every page. */
function useProject() {
  const all = useRows('projects');
  const [id, set] = useState(chosen);
  const p = all.find((x) => x._id === id) ?? all[0];
  const pick = all.length > 1 && (
    <Input
      label="Project"
      value={p?._id}
      pairs={all.map((x) => [x._id, x.name])}
      onChange={(x) => {
        if (x) {
          remember(x);
          set(x);
        }
      }}
    />
  );
  return { p: p as Rec | undefined, pick };
}
const NoProject = () => (
  <div className="pane empty">
    <b>No project yet</b>
    <p>Your builder has not linked a project to your account. Ask them to do this.</p>
  </div>
);
const useInvoices = (p?: Rec) => useRows('clientInvoices').filter((x) => x.projectId === p?._id);
const left = (i: Rec) => i.amount - i.received;
const Waiting = ({ p }: { p: Rec }) => {
  const d = useRows('drawings', { status: 'Waiting' }).filter((x) => x.projectId === p._id),
    i = useInvoices(p).filter((x) => x.status !== 'Paid');
  return (
    <Pane title="Waiting for you">
      {d.map((x) => (
        <div key={x._id} className="row between wrap" style={{ padding: '8px 0' }}>
          <div>
            <b>Approve {x.title.toLowerCase()}</b>
            <p className="muted">
              Drawing {x.no}, revision {x.rev}, sent {day(x.date)}
            </p>
          </div>
          <Link className="btn primary" to={screenPath('CL13', x._id)}>
            Review drawing
          </Link>
        </div>
      ))}
      {i.map((x) => (
        <div key={x._id} className="row between wrap" style={{ padding: '8px 0' }}>
          <div>
            <b>Pay {short(left(x))}</b>
            <p className="muted">
              {x.what}, due {day(x.due)}
            </p>
          </div>
          <Link className="btn" to={screenPath('CL16', x._id)}>
            Open invoice
          </Link>
        </div>
      ))}
      {!d.length && !i.length && <p className="muted">Nothing needs your reply today.</p>}
    </Pane>
  );
};
const useMilestones = (p?: Rec) =>
  useRows('milestones')
    .filter((x) => x.projectId === p?._id)
    .sort((a, b) => a.forecast.localeCompare(b.forecast));
const Coming = ({ p }: { p: Rec }) => {
  const m = useMilestones(p).filter((x) => x.status !== 'Done');
  return (
    <Pane title="Coming up">
      {m.length ? (
        <KV items={m.slice(0, 6).map((x) => [day(x.forecast), x.name])} />
      ) : (
        <p className="muted">No milestone is planned.</p>
      )}
    </Pane>
  );
};
export function Dashboard() {
  const me = useMe();
  const { p, pick } = useProject();
  const i = useInvoices(p);
  const next = useMilestones(p).find((x) => x.status !== 'Done');
  if (!p) return <NoProject />;
  return (
    <>
      <Head title={`${greeting()}, ${me.user.name.split(' ')[0]}`} sub={`${p.name}, ${p.place}`}>
        {pick}
      </Head>
      <div className="split">
        <Pane>
          <div className="row" style={{ gap: 24, alignItems: 'flex-start' }}>
            <div style={{ width: 170, flex: 'none' }}>
              <Tower pct={p.done} />
            </div>
            <div>
              <p style={{ fontSize: 46, fontWeight: 690, fontStretch: '114%', lineHeight: 1.1 }}>{p.done}%</p>
              <p>of the project is built.</p>
              {next && (
                <p style={{ margin: '12px 0' }}>
                  Next: {next.name}, expected {day(next.forecast)}.
                </p>
              )}
              <Link className="link" to={screenPath('CL07')}>
                See progress
              </Link>
            </div>
          </div>
        </Pane>
        <Waiting p={p} />
      </div>
      <Figs
        items={[
          [
            'Planned finish',
            day(p.finish),
            p.finish < TODAY ? 'This date has passed' : `${daysBetween(TODAY, p.finish)} days left`,
          ],
          ['Paid so far', short(sum(i, 'received')), `of ${short(sum(i, 'amount'))} billed`],
          [
            'Planned progress',
            `${p.planned}%`,
            p.done >= p.planned ? 'On plan' : `${p.planned - p.done} points behind`,
          ],
        ]}
      />
      <Coming p={p} />
    </>
  );
}
export function Projects() {
  const me = useMe();
  const all = useRows('projects');
  if (!all.length) return <NoProject />;
  return (
    <>
      <Head title="My projects" />
      {all.map((x) => (
        <Pane
          key={x._id}
          title={
            <Link className="link" to={screenPath('CL06')} onClick={() => remember(x._id)}>
              {x.name}
            </Link>
          }
        >
          <div className="row between small">
            <span>{x.done}% built</span>
            <span className="muted">{x.planned}% planned</span>
          </div>
          <Bar value={x.done} mark={x.planned} />
          <div style={{ height: 10 }} />
          <KV
            items={[
              ['Place', x.place],
              ['Builder', orgName(me)],
              ['Project manager', x.manager],
            ]}
          />
        </Pane>
      ))}
    </>
  );
}
export function ProjectDetails() {
  const me = useMe();
  const { p, pick } = useProject();
  if (!p) return <NoProject />;
  return (
    <>
      <Head title={p.name} sub={`${p.kind}, ${p.place}`}>
        <Chip>{p.status}</Chip>
        {pick}
      </Head>
      <div className="split">
        <Pane title="Project">
          <KV
            items={[
              ['Place', p.place],
              ['Type', p.kind],
              ['Started', day(p.start)],
              ['Planned finish', day(p.finish)],
              ['Built', `${p.done}%`],
            ]}
          />
        </Pane>
        <Pane title="People">
          <KV
            items={[
              ['Builder', orgName(me)],
              ['Project manager', p.manager],
            ]}
          />
          <p style={{ marginTop: 14 }}>
            <Link className="btn" to={screenPath('CL19')}>
              Send a message
            </Link>
          </p>
        </Pane>
      </div>
    </>
  );
}
export function Progress() {
  const { p, pick } = useProject();
  const m = useMilestones(p);
  if (!p) return <NoProject />;
  const gap = p.done - p.planned,
    last = m.at(-1),
    done = m.filter((x) => x.status === 'Done').length;
  return (
    <div className="split" style={{ gap: 40 }}>
      <Pane>
        <Tower w={514} h={640} pct={p.done} />
        <p className="small muted" style={{ marginTop: 12 }}>
          A drawing filled to the reported percentage. It does not show single floors.
        </p>
      </Pane>
      <div className="col" style={{ gap: 22 }}>
        {pick}
        <div>
          <h1 style={{ fontSize: 'clamp(28px,3.4vw,42px)', fontStretch: '115%' }}>
            {p.name} is {p.done}% built
          </h1>
          <p style={{ fontSize: 17, marginTop: 12 }}>
            {gap >= 0 ? 'The work is on plan' : `The work is ${-gap} points behind the plan`}. {done} of {m.length}{' '}
            milestones are done.
          </p>
        </div>
        <Figs
          items={[
            ['Planned finish', day(p.finish)],
            ['Last milestone expected', last ? day(last.forecast) : 'Not set', last?.name],
          ]}
        />
        <Coming p={p} />
        <Waiting p={p} />
      </div>
    </div>
  );
}
export function Timeline() {
  const { p, pick } = useProject();
  const m = useMilestones(p);
  return (
    <>
      <Head title="Timeline" sub="What was agreed and what is expected now">
        {pick}
      </Head>
      <Pane>
        <ol style={{ listStyle: 'none', padding: 0 }}>
          {!m.length && <li className="muted">No milestones yet.</li>}
          {m.map((x) => {
            const late = daysBetween(x.due, x.forecast);
            return (
              <li
                key={x._id}
                style={{
                  borderLeft: `5px solid ${x.status === 'Done' ? 'var(--net)' : x.status === 'In progress' ? 'var(--yel)' : 'var(--line)'}`,
                  padding: '4px 0 26px 20px',
                }}
              >
                <div className="row wrap">
                  <b style={{ fontSize: 17 }}>{x.name}</b>
                  <Chip>{x.status}</Chip>
                </div>
                <p>
                  {x.status === 'Done' ? 'Finished' : 'Expected'} {day(x.forecast)}
                </p>
                <p className="muted small">
                  Agreed {day(x.due)}
                  {late > 0 ? `, ${late} days later` : ''}
                </p>
              </li>
            );
          })}
        </ol>
      </Pane>
    </>
  );
}
const isPhoto = (x: Rec) => /photo|picture/i.test(x.kind);
function Shots({ d }: { d: Rec }) {
  const f = useFiles('documents', d._id).data?.data.filter((x) => x.mime.startsWith('image/')) ?? [];
  return (
    <>
      {f.map((x) => (
        <figure key={x.id}>
          <Picture path={`/documents/${d._id}/files/${x.id}`} alt={d.name} />
          <figcaption style={{ marginTop: 6 }}>
            <b>{d.name}</b>
            <div className="small muted">{day(d.date)}</div>
          </figcaption>
        </figure>
      ))}
    </>
  );
}
export function Photos() {
  const { p, pick } = useProject();
  const d = useRows('documents')
    .filter((x) => x.projectId === p?._id && isPhoto(x))
    .sort((a, b) => b.date.localeCompare(a.date));
  return (
    <>
      <Head title="Site photographs" sub={p?.name}>
        {pick}
      </Head>
      {d.length ? (
        <div className="photos">
          {d.slice(0, 40).map((x) => (
            <Shots key={x._id} d={x} />
          ))}
        </div>
      ) : (
        <div className="pane empty">
          <b>No photographs yet</b>
          <p>Pictures your builder shares show here.</p>
        </div>
      )}
    </>
  );
}
function Drawing({ d }: { d: Rec }) {
  const f = useFiles('drawings', d._id).data?.data[0];
  const [text, set] = useState('');
  const [err, setErr] = useState('');
  const open = d.status === 'Waiting';
  const may = (to: string) => d.steps?.some((s) => s.to === to);
  return (
    <>
      <Head title={d.title} sub={`Drawing ${d.no}, revision ${d.rev}. Sent by ${d.by} on ${day(d.date)}`}>
        {open ? (
          <>
            {may('Returned') && (
              <Btn
                onClick={async () => {
                  if (!text.trim()) return setErr('Say what should change');
                  await step('drawings', d._id, 'Returned', text.trim());
                  toast('Your comments were sent');
                }}
              >
                Ask for changes
              </Btn>
            )}
            {may('Current') && (
              <Btn
                kind="primary"
                onClick={async () => {
                  await step('drawings', d._id, 'Current', text.trim());
                  toast('Drawing approved');
                }}
              >
                Approve drawing
              </Btn>
            )}
          </>
        ) : (
          <Chip>{d.status}</Chip>
        )}
      </Head>
      <div className="split">
        <Pane className="wide" title="Drawing">
          {f ? (
            <Preview e="drawings" id={d._id} f={f} />
          ) : (
            <p className="muted">The builder has not attached the drawing file yet.</p>
          )}
        </Pane>
        <div className="col fix">
          <Pane title="What changed">
            <p>{d.change || 'Nothing was written.'}</p>
          </Pane>
          {open && (
            <Pane title="Comment">
              <Input
                label="Needed only if you ask for changes"
                type="long"
                value={text}
                error={err}
                onChange={(v) => {
                  set(v);
                  setErr('');
                }}
              />
            </Pane>
          )}
          <Files e="drawings" id={d._id} />
        </div>
      </div>
    </>
  );
}
export function DrawingApproval() {
  const { id } = useParams();
  const { p } = useProject();
  const all = useRows('drawings').filter((x) => id || x.projectId === p?._id);
  const d = id ? all.find((x) => x._id === id) : (all.find((x) => x.status === 'Waiting') ?? all[0]);
  if (!d)
    return (
      <>
        <Head title="Drawing approvals" />
        <div className="pane empty">
          <b>No drawing is waiting for you</b>
          <p>Drawings your builder shares show here.</p>
        </div>
      </>
    );
  const others = all.filter((x) => x._id !== d._id);
  return (
    <>
      <Drawing key={d._id} d={d} />
      {others.length > 0 && (
        <Pane flush title="Other drawings">
          <Table
            head={['Drawing', 'Title', 'Revision', 'Date', 'Status']}
            rows={others.map((x) => [
              <Link className="link" to={screenPath('CL13', x._id)}>
                {x.no}
              </Link>,
              x.title,
              x.rev,
              day(x.date),
              <Chip>{x.status}</Chip>,
            ])}
          />
        </Pane>
      )}
    </>
  );
}
export function Contract() {
  const { p, pick } = useProject();
  const l = useInvoices(p),
    d = useRows('documents').filter(
      (x) => x.projectId === p?._id && /contract|quotation|agreement/i.test(x.kind + x.name),
    );
  return (
    <>
      <Head title="Quotation and contract" sub={p?.name}>
        {pick}
      </Head>
      <Figs
        items={[
          ['Billed so far', short(sum(l, 'amount'))],
          ['Paid', short(sum(l, 'received'))],
          ['Still to pay', short(sum(l, 'amount') - sum(l, 'received'))],
        ]}
      />
      {d.length ? (
        d.map((x) => <Files key={x._id} e="documents" id={x._id} title={`${x.name}, ${day(x.date)}`} />)
      ) : (
        <div className="pane empty">
          <b>No contract document is shared yet</b>
          <p>Your builder can share the signed contract and quotations here.</p>
        </div>
      )}
    </>
  );
}
const Pay = ({ i, onClose }: { i: Rec; onClose: () => void }) => {
  const me = useMe();
  return (
    <Dialog title={`Pay ${inr(left(i))}`} onClose={onClose}>
      <p>
        Online payment is not available yet. Pay {orgName(me)} by bank transfer and write <b>{i.no}</b> as the
        reference. The invoice changes to paid when they record your payment.
      </p>
      <p className="muted">Check the bank details with your builder by phone before you pay.</p>
      <div className="row">
        <Btn onClick={onClose}>Close</Btn>
      </div>
    </Dialog>
  );
};
export function Invoices() {
  const { p, pick } = useProject();
  const l = useInvoices(p);
  const [pay, setPay] = useState<Rec>();
  const total = sum(l, 'amount'),
    paid = sum(l, 'received');
  return (
    <>
      <Head title="Invoices" sub={p?.name}>
        {pick}
      </Head>
      {total > 0 && (
        <Pane>
          <div
            style={{ display: 'flex', height: 26 }}
            role="img"
            aria-label={`${short(paid)} paid, ${short(total - paid)} to pay`}
          >
            <i style={{ width: `${(paid / total) * 100}%`, background: 'var(--net)' }} />
            <i className="hatch" style={{ flex: 1 }} />
          </div>
          <div className="row between wrap" style={{ marginTop: 10 }}>
            <b>{short(paid)} paid</b>
            <b>{short(total - paid)} to pay</b>
          </div>
        </Pane>
      )}
      <Pane flush>
        {l.length ? (
          <Table
            head={['Invoice', 'For', 'Issued', 'Due', '>Amount', 'Status', '']}
            rows={l.map((i) => [
              <Link className="link" to={screenPath('CL16', i._id)}>
                {i.no}
              </Link>,
              i.what,
              day(i.date),
              day(i.due),
              <b>{short(i.amount)}</b>,
              <Chip>{i.status}</Chip>,
              i.status === 'Paid' ? (
                ''
              ) : (
                <Btn kind="primary" onClick={() => setPay(i)}>
                  Pay invoice
                </Btn>
              ),
            ])}
          />
        ) : (
          <p className="pad muted">No invoices yet.</p>
        )}
      </Pane>
      {pay && <Pay i={pay} onClose={() => setPay(undefined)} />}
    </>
  );
}
export function InvoiceDetails() {
  const { id } = useParams();
  const all = useRows('clientInvoices');
  const i = id ? all.find((x) => x._id === id) : all[0];
  const [pay, setPay] = useState(false);
  if (!i)
    return (
      <div className="pane empty">
        <b>{id ? 'This invoice was not found' : 'No invoices yet'}</b>
        <Link className="btn" to={screenPath('CL15')}>
          Go to invoices
        </Link>
      </div>
    );
  return (
    <>
      <Link className="link" to={screenPath('CL15')}>
        Back to invoices
      </Link>
      <Head title={i.no} sub={i.what}>
        <Chip>{i.status}</Chip>
        <Btn icon="print" onClick={() => window.print()}>
          Print
        </Btn>
        {i.status !== 'Paid' && (
          <Btn kind="primary" onClick={() => setPay(true)}>
            Pay invoice
          </Btn>
        )}
      </Head>
      <div className="split">
        <Pane title="Amount">
          <KV
            items={[
              ['Total with GST', <b style={{ fontSize: 22 }}>{inr(i.amount)}</b>],
              ['Paid', inr(i.received)],
              ['Still to pay', inr(left(i))],
              ['Issued', day(i.date)],
              ['Due', day(i.due)],
            ]}
          />
        </Pane>
        <Files e="clientInvoices" id={i._id} />
      </div>
      {pay && <Pay i={i} onClose={() => setPay(false)} />}
    </>
  );
}
export function Payments() {
  const { p, pick } = useProject();
  const l = useInvoices(p).filter((x) => x.received);
  return (
    <>
      <Head title="Payment history" sub={p?.name}>
        {pick}
      </Head>
      <Pane flush>
        <Table
          head={['Invoice', 'For', 'Due', '>Paid']}
          rows={l.map((i) => [
            <Link className="link" to={screenPath('CL16', i._id)}>
              {i.no}
            </Link>,
            i.what,
            day(i.due),
            inr(i.received),
          ])}
          total={['Total', '', '', inr(sum(l, 'received'))]}
        />
      </Pane>
    </>
  );
}
export function Outstanding() {
  const { p, pick } = useProject();
  const l = useInvoices(p).filter((x) => x.status !== 'Paid');
  return (
    <>
      <Head title="Outstanding payments" sub={p?.name}>
        {pick}
      </Head>
      {l.length ? (
        l.map((i) => {
          const days = daysBetween(TODAY, i.due);
          return (
            <Pane
              key={i._id}
              title={i.no}
              actions={
                <Chip tone={days < 0 ? 'x' : 'y'}>{days < 0 ? `${-days} days late` : `Due in ${days} days`}</Chip>
              }
            >
              <div className="row between wrap">
                <div>
                  <b style={{ fontSize: 22 }}>{inr(left(i))}</b>
                  <p className="muted">{i.what}</p>
                </div>
                <Link className="btn primary" to={screenPath('CL16', i._id)}>
                  Open invoice
                </Link>
              </div>
            </Pane>
          );
        })
      ) : (
        <div className="pane empty">
          <b>Nothing is due</b>
          <p>New invoices will show here.</p>
        </div>
      )}
    </>
  );
}
