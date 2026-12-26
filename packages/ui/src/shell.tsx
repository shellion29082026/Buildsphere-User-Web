import { Component, Suspense, useEffect, useMemo, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import {
  entities,
  matches,
  orgName,
  refresh,
  retry,
  rows,
  search,
  signOut,
  start,
  switchCompany,
  useMe,
  useRowsSoon,
  useSession,
  type Filter,
  type Rec,
} from '@buildsphere/data';
import { AppCtx, mayOpen, screenName, screenPath, useApp, type AppDef, type NavItem, type Spec } from './app-context';
import { initials, plain } from './format';
import { Avatar, Btn, Icon, Mark, toast, Toaster } from './kit';
import { AllScreens, ScreenView } from './screens';

const Count = ({ e, f }: { e: string; f: Filter }) => {
  const n = useRowsSoon(e).filter((r) => matches(r, f)).length;
  return n ? <em>{n}</em> : null;
};

function Search() {
  const app = useApp();
  const [q, set] = useState('');
  const loc = useLocation();
  useEffect(() => set(''), [loc.pathname]);
  const [hits, setHits] = useState<{ q: string; list: [string, string, string][] }>({ q: '', list: [] });
  const records = useMemo(
    () =>
      Object.entries(app.screens).flatMap(([id, x]): [string, string][] => {
        const e = x.k === 'detail' ? x.e : x.k === 'page' ? x.detailOf : undefined;
        return e && entities[e].label && mayOpen(x) ? [[id, e]] : [];
      }),
    [app],
  );
  // Lists already on this device are searched at once. The server searches the others.
  useEffect(() => {
    const s = q.trim();
    if (s.length < 2) return;
    let on = true;
    const t = setTimeout(async () => {
      const line = (id: string, e: string, r: Rec): [string, string, string] => {
        const f = entities[e].fields;
        return [screenPath(id, r._id), `${plain(r[f[0].key], f[0])}, ${plain(r[f[1].key], f[1])}`, entities[e].one];
      };
      const near = records.map(([id, e]) =>
        rows(e)
          .filter((r) =>
            entities[e].fields.slice(0, 3).some((y) =>
              String(r[y.key] ?? '')
                .toLowerCase()
                .includes(s.toLowerCase()),
            ),
          )
          .slice(0, 4)
          .map((r) => line(id, e, r)),
      );
      const far = await Promise.all(
        records
          .filter(([, e]) => !rows(e).length)
          .slice(0, 8)
          .map(([id, e]) =>
            search(e, s).then(
              (l) => l.map((r) => line(id, e, r)),
              () => [],
            ),
          ),
      );
      if (on) setHits({ q: s, list: [...near, ...far].flat().slice(0, 12) });
    }, 250);
    return () => {
      on = false;
      clearTimeout(t);
    };
  }, [q, records]);
  const found = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (s.length < 2) return [];
    const pages = Object.entries(app.screens)
      .filter(([id, x]) => x.k !== 'auth' && mayOpen(x) && screenName(id).toLowerCase().includes(s))
      .map(([id]): [string, string, string] => [screenPath(id), screenName(id), 'Screen']);
    return [...pages.slice(0, 6), ...(hits.q.toLowerCase() === s ? hits.list : [])];
  }, [q, app, hits]);
  return (
    <div className="search">
      <Icon name="search" size={16} />
      <input
        className="input"
        type="search"
        aria-label="Search screens and records"
        placeholder="Search"
        value={q}
        onChange={(e) => set(e.target.value)}
        onKeyDown={(e) => e.key === 'Escape' && set('')}
      />
      {q.trim().length > 1 && (
        <div className="results">
          {found.map(([to, a, b]) => (
            <Link key={to + a} to={to}>
              <b>{a}</b>
              <div className="small muted">{b}</div>
            </Link>
          ))}
          {!found.length && (
            <p className="pad muted">{hits.q === q.trim() ? `Nothing found for “${q}”.` : 'Searching'}</p>
          )}
        </div>
      )}
    </div>
  );
}
function UserMenu() {
  const app = useApp();
  const me = useMe();
  const { memberships, current } = useSession();
  const [open, set] = useState(false);
  const loc = useLocation();
  useEffect(() => set(false), [loc.pathname]);
  return (
    <div className="menu">
      <button className="iconbtn" aria-label="Account menu" aria-expanded={open} onClick={() => set(!open)}>
        <Avatar>{initials(me.user.name)}</Avatar>
      </button>
      {open && (
        <div>
          <span>
            <b>{me.user.name}</b>
            <br />
            <span className="small muted">
              {me.role ? `${me.role}, ` : ''}
              {orgName(me)}
            </span>
          </span>
          {memberships
            .filter((m) => m.id !== current?.id)
            .map((m) => (
              <button key={m.id} onClick={() => switchCompany(m.id).catch((x: Error) => toast(x.message, true))}>
                Change to {m.company}
              </button>
            ))}
          {app.settings && mayOpen(app.screens[app.settings]) && (
            <Link to={screenPath(app.settings)}>{screenName(app.settings)}</Link>
          )}
          <Link to="/screens">All screens</Link>
          <button onClick={() => void signOut()}>Sign out</button>
        </div>
      )}
    </div>
  );
}
const owns = (n: NavItem, path: string, app: AppDef) => {
  const at = Object.keys(app.screens).find((i) => path === screenPath(i) || path.startsWith(screenPath(i) + '/'));
  return !!at && n.ids.includes(at);
};
function Shell({ children }: { children: ReactNode }) {
  const app = useApp();
  const me = useMe();
  const { pathname } = useLocation();
  const [open, set] = useState(false);
  useEffect(() => {
    set(false);
    window.scrollTo(0, 0);
  }, [pathname]);
  const topped = app.variant === 'top' || app.variant === 'client';
  const current = app.nav.find((n) => owns(n, pathname, app));
  /** Record, create and edit pages are opened from lists, so menus leave them out. */
  const inMenu = (id: string) => {
    const k = app.screens[id].k;
    return (
      k !== 'detail' &&
      k !== 'edit' &&
      k !== 'form' &&
      k !== 'auth' &&
      !('detailOf' in app.screens[id]) &&
      mayOpen(app.screens[id])
    );
  };
  const menu = (n: NavItem) => n.ids.filter(inMenu);
  const nav = app.nav.filter((n) => menu(n).length);
  const side = (
    <nav className="side" aria-label="Main">
      <Link to={screenPath(app.home)} className="logo" aria-label="BuildSphere home">
        {app.variant === 'rail' ? (
          <Mark size={32} />
        ) : (
          <>
            <Mark color={app.variant === 'erp' ? '#fff' : '#0E5A47'} />
            BuildSphere
          </>
        )}
      </Link>
      {nav.map((n) => {
        const on = n === current;
        const subs = menu(n);
        return (
          <div key={n.label}>
            <Link className={`item ${on ? 'on' : ''}`} to={screenPath(subs[0])}>
              <Icon name={n.icon} size={app.variant === 'rail' ? 22 : 18} />
              {n.label}
              {n.badge && <Count {...n.badge} />}
            </Link>
            {app.variant === 'erp' && on && subs.length > 1 && (
              <div className="sub">
                {subs.map((i) => (
                  <Link key={i} className={pathname.startsWith(screenPath(i)) ? 'on' : ''} to={screenPath(i)}>
                    {screenName(i)}
                  </Link>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </nav>
  );
  return (
    <div
      className={`${topped ? app.variant : `shell ${app.variant === 'erp' ? '' : app.variant}`} ${open ? 'open' : ''}`}
    >
      {topped ? open && <div className="light">{side}</div> : side}
      <button className="scrim" aria-label="Close menu" onClick={() => set(false)} />
      <div className="main">
        <div className="topbar">
          <button className="iconbtn burger" aria-label="Open menu" onClick={() => set(true)}>
            <Icon name="menu" size={22} />
          </button>
          {topped ? (
            <>
              <Link to={screenPath(app.home)} className="logo hide-sm" style={{ marginRight: 14 }}>
                <Mark color="#0E5A47" />
                BuildSphere
              </Link>
              <nav className="topnav" style={{ minHeight: 60 }} aria-label="Main">
                {nav.map((n) => (
                  <Link key={n.label} className={n === current ? 'on' : ''} to={screenPath(menu(n)[0])}>
                    {n.label}
                  </Link>
                ))}
              </nav>
            </>
          ) : (
            <b className="hide-sm">{orgName(me)}</b>
          )}
          <Search />
          {app.bell && (
            <Link className="iconbtn" aria-label={screenName(app.bell)} to={screenPath(app.bell)}>
              <Icon name="bell" size={20} />
            </Link>
          )}
          <UserMenu />
        </div>
        <main className="content">
          {app.variant !== 'erp' && current && menu(current).length > 1 && (
            <nav className="tabs" aria-label={current.label}>
              {menu(current).map((i) => (
                <Link key={i} className={pathname.startsWith(screenPath(i)) ? 'on' : ''} to={screenPath(i)}>
                  {screenName(i)}
                </Link>
              ))}
            </nav>
          )}
          {children}
        </main>
      </div>
    </div>
  );
}
const Loading = () => (
  <p className="muted" role="status" style={{ padding: 24 }}>
    Loading
  </p>
);
class Catch extends Component<{ children: ReactNode; at: string }, { error?: Error; at: string }> {
  state: { error?: Error; at: string } = { at: this.props.at };
  static getDerivedStateFromError = (error: Error) => ({ error });
  static getDerivedStateFromProps = (p: { at: string }, s: { at: string }) =>
    p.at === s.at ? null : { error: undefined, at: p.at };
  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <div className="pane empty" role="alert">
        <b>This page could not be opened</b>
        <p>{'status' in error ? error.message : 'Something on this page went wrong. Open it again.'}</p>
        <Btn
          onClick={() => {
            retry();
            this.setState({ error: undefined });
          }}
        >
          Try again
        </Btn>
      </div>
    );
  }
}
const Guard = ({ s, children }: { s: Spec; children: ReactNode }) => {
  const app = useApp();
  return mayOpen(s) ? (
    children
  ) : (
    <div className="pane empty">
      <h1 style={{ fontSize: 20 }}>You do not have access to this page</h1>
      <p>Ask an administrator of your company if you need it.</p>
      <Link className="btn" to={screenPath(app.home)}>
        Go to start
      </Link>
    </div>
  );
};
export function AppRoutes({ app }: { app: AppDef }) {
  const s = useSession();
  const { pathname } = useLocation();
  useEffect(() => {
    void start(app.key);
  }, [app]);
  // Coming back to the tab shows what others changed in the meantime.
  useEffect(() => {
    const back = () => document.visibilityState === 'visible' && refresh();
    document.addEventListener('visibilitychange', back);
    return () => document.removeEventListener('visibilitychange', back);
  }, []);
  if (s.status === 'checking') return <Loading />;
  if (s.status === 'down')
    return (
      <div className="empty" role="alert">
        <h1>BuildSphere cannot be reached</h1>
        <p>{s.error}</p>
        <Btn onClick={() => start(app.key)}>Try again</Btn>
        <Toaster />
      </div>
    );
  const signedIn = s.status === 'in';
  const open = (id: string) => {
    const x = app.screens[id];
    return x.k === 'auth' || (x.k === 'page' && !!x.open);
  };
  const first = (t: (x: Spec) => boolean) => Object.keys(app.screens).find((i) => t(app.screens[i]));
  const signIn = first((x) => x.k === 'auth' && x.step === 'signin')!;
  const start_ = first((x) => x.k === 'page' && !!x.open) ?? signIn;
  const gate = (x: ReactNode) =>
    signedIn ? (
      <Shell key={s.current?.id}>
        <Catch at={pathname}>
          <Suspense fallback={<Loading />}>{x}</Suspense>
        </Catch>
      </Shell>
    ) : (
      <Navigate to={screenPath(signIn)} state={{ from: pathname }} replace />
    );
  return (
    <AppCtx value={app}>
      <Routes>
        {Object.entries(app.screens).map(([id, x]) => (
          <Route
            key={id}
            path={screenPath(id) + (x.k === 'detail' || x.k === 'edit' || (x.k === 'page' && x.param) ? '/:id?' : '')}
            element={
              open(id) ? (
                <ScreenView id={id} s={x} />
              ) : (
                gate(
                  <Guard s={x}>
                    <ScreenView id={id} s={x} />
                  </Guard>,
                )
              )
            }
          />
        ))}
        <Route path="/screens" element={gate(<AllScreens />)} />
        <Route path="/" element={<Navigate to={signedIn ? screenPath(app.home) : screenPath(start_)} replace />} />
        <Route
          path="*"
          element={gate(
            <div className="empty">
              <h1>This page does not exist</h1>
              <p>Check the address, or go back to the start.</p>
              <Link className="btn primary" to={screenPath(app.home)}>
                Go to start
              </Link>
            </div>,
          )}
        />
      </Routes>
      <Toaster />
    </AppCtx>
  );
}
export const mount = (app: AppDef) =>
  createRoot(document.getElementById('root')!).render(
    <BrowserRouter>
      <AppRoutes app={app} />
    </BrowserRouter>,
  );
