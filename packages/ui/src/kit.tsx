import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type MouseEvent, type ReactNode } from 'react';
import * as P from './icons';
import { tone } from './format';

export type IconName = keyof typeof P.icons;
export const Icon = ({ name, size = 18, fill }: { name: IconName; size?: number; fill?: boolean }) => {
  const C = P.icons[name];
  return <C className="icon" size={size} weight={fill ? 'fill' : 'regular'} aria-hidden />;
};
export function Btn({
  kind = '',
  icon,
  children,
  onClick,
  disabled,
  ...p
}: {
  kind?: 'primary' | 'danger' | 'sm' | '';
  icon?: IconName;
  onClick?: (e: MouseEvent<HTMLButtonElement>) => unknown;
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onClick'>) {
  const [busy, setBusy] = useState(false);
  /** While a request runs the button waits, so nothing is sent twice. A refusal is shown in the server's words. */
  const click = (e: MouseEvent<HTMLButtonElement>) => {
    const r = onClick?.(e);
    if (r instanceof Promise) {
      setBusy(true);
      r.catch((x: Error) => toast(x.message, true)).finally(() => setBusy(false));
    }
  };
  return (
    <button
      type="button"
      className={`btn ${kind}`}
      {...p}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      onClick={click}
    >
      {icon && <Icon name={icon} />}
      {children}
    </button>
  );
}
export const Chip = ({ children, tone: t }: { children: string; tone?: string }) => (
  <span className={`chip ${t ?? tone(children)}`}>{children}</span>
);
export const Pane = ({
  title,
  actions,
  children,
  flush,
  className = '',
}: {
  title?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  flush?: boolean;
  className?: string;
}) => (
  <section className={`pane ${className}`}>
    {title && (
      <header>
        <h2>{title}</h2>
        {actions && <div className="row wrap">{actions}</div>}
      </header>
    )}
    <div className={flush ? '' : 'pad'}>{children}</div>
  </section>
);
export const Head = ({ title, sub, children }: { title: string; sub?: ReactNode; children?: ReactNode }) => (
  <div className="row between wrap">
    <div>
      <h1>{title}</h1>
      {sub && (
        <p className="muted" style={{ marginTop: 3 }}>
          {sub}
        </p>
      )}
    </div>
    {children && <div className="row wrap">{children}</div>}
  </div>
);
export const Figs = ({ items }: { items: [label: string, value: ReactNode, note?: ReactNode][] }) => (
  <div className="figs">
    {items.map(([a, b, c]) => (
      <div key={a}>
        <span className="muted">{a}</span>
        <b>{b}</b>
        <span className="small muted">{c}</span>
      </div>
    ))}
  </div>
);
export const KV = ({ items }: { items: [string, ReactNode][] }) => (
  <dl>
    {items.map(([a, b]) => (
      <div className="kv" key={a}>
        <dt>{a}</dt>
        <dd>{b}</dd>
      </div>
    ))}
  </dl>
);
export const Bar = ({ value, mark, color }: { value: number; mark?: number; color?: string }) => (
  <div className="bar" role="img" aria-label={`${value}%`}>
    <i style={{ width: `${Math.min(100, Math.max(0, value))}%`, background: color }} />
    {mark !== undefined && <b style={{ left: `${mark}%` }} />}
  </div>
);
export const Avatar = ({ children }: { children: string }) => (
  <span className="avatar" aria-hidden>
    {children}
  </span>
);
export type Col = string; // a leading ">" aligns the column right
export const Table = ({
  head,
  rows,
  total,
  on,
}: {
  head: Col[];
  rows: ReactNode[][];
  total?: ReactNode[];
  on?: number;
}) => (
  <div className="scroll">
    <table>
      <thead>
        <tr>
          {head.map((h, i) => (
            <th key={i} className={h.startsWith('>') ? 'right' : ''}>
              {h.replace('>', '')}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i} className={on === i ? 'on' : ''}>
            {r.map((c, k) => (
              <td key={k} className={head[k]?.startsWith('>') ? 'right nowrap' : ''}>
                {c}
              </td>
            ))}
          </tr>
        ))}
        {total && (
          <tr className="total">
            {total.map((c, k) => (
              <td key={k} className={head[k]?.startsWith('>') ? 'right nowrap' : ''}>
                {c}
              </td>
            ))}
          </tr>
        )}
      </tbody>
    </table>
  </div>
);
export const Seg = ({
  value,
  options,
  onChange,
  label,
}: {
  value: string;
  options: string[];
  onChange: (v: string) => void;
  label: string;
}) => (
  <div className="seg" role="group" aria-label={label}>
    {options.map((o) => (
      <button key={o} type="button" aria-pressed={o === value} onClick={() => onChange(o)}>
        {o}
      </button>
    ))}
  </div>
);
export const Tabs = ({
  value,
  options,
  onChange,
}: {
  value: string;
  options: string[];
  onChange: (v: string) => void;
}) => (
  <div className="tabs" role="tablist">
    {options.map((o) => (
      <button
        key={o}
        type="button"
        role="tab"
        aria-selected={o === value}
        className={o === value ? 'on' : ''}
        onClick={() => onChange(o)}
      >
        {o}
      </button>
    ))}
  </div>
);

export type InputProps = {
  label: string;
  value: any;
  onChange: (v: any) => void;
  type?: string;
  options?: string[];
  error?: string;
  full?: boolean;
  hint?: string;
  /** Options are suggestions, and other text is accepted too. */
  free?: boolean;
  /** Choices with an id behind each name. */
  pairs?: [id: string, name: string][];
  disabled?: boolean;
};
export function Input({
  label,
  value,
  onChange,
  type = 'text',
  options,
  error,
  full,
  hint,
  free,
  pairs,
  disabled,
}: InputProps) {
  const id = useId();
  const common = {
    className: 'input',
    'aria-invalid': !!error || undefined,
    'aria-describedby': error || hint ? id : undefined,
    'aria-label': label,
    value: value ?? '',
    disabled,
  };
  return (
    <label className={`field ${full ? 'full' : ''}`}>
      <span>{label}</span>
      {pairs ? (
        <select {...common} onChange={(e) => onChange(e.target.value)}>
          <option value="">Choose</option>
          {pairs.map(([i, n]) => (
            <option key={i} value={i}>
              {n}
            </option>
          ))}
        </select>
      ) : options && free ? (
        <>
          <input {...common} list={`${id}-list`} autoComplete="off" onChange={(e) => onChange(e.target.value)} />
          <datalist id={`${id}-list`}>
            {options.map((o) => (
              <option key={o} value={o} />
            ))}
          </datalist>
        </>
      ) : options ? (
        <select {...common} onChange={(e) => onChange(e.target.value)}>
          <option value="">Choose</option>
          {(options.includes(value) || !value ? options : [value, ...options]).map((o) => (
            <option key={o}>{o}</option>
          ))}
        </select>
      ) : type === 'long' ? (
        <textarea {...common} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <input
          {...common}
          type={type}
          step="any"
          onChange={(e) =>
            onChange(type === 'number' ? (e.target.value === '' ? '' : +e.target.value) : e.target.value)
          }
        />
      )}
      {(error || hint) && (
        <div id={id} className={error ? 'err' : 'small muted'}>
          {error ?? hint}
        </div>
      )}
    </label>
  );
}
export function Dialog({
  title,
  onClose,
  children,
  drawer,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  drawer?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      className={drawer ? 'drawer' : ''}
      aria-label={title}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
    >
      <div className="box">
        <div className="row between">
          <h2 style={{ fontSize: 20 }}>{title}</h2>
          <button className="iconbtn" aria-label="Close" onClick={onClose}>
            <Icon name="x" />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
let show: (s: string, bad: boolean) => void = () => {};
export const toast = (s: string, bad = false) => show(s, bad);
export function Toaster() {
  const [t, set] = useState<{ s: string; bad: boolean }>();
  const timer = useRef(0);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    show = (s, bad) => {
      set({ s, bad });
      clearTimeout(timer.current);
      timer.current = window.setTimeout(() => set(undefined), bad ? 7000 : 3600);
    };
  }, []);
  // A popover sits above open dialogs, so the message is never hidden behind one.
  useEffect(() => {
    const b = box.current;
    if (t && b) {
      if (b.matches(':popover-open')) b.hidePopover();
      b.showPopover();
    }
  }, [t]);
  return (
    <div aria-live="polite">
      {t && (
        <div ref={box} popover="manual" role={t.bad ? 'alert' : undefined} className={`toast ${t.bad ? 'bad' : ''}`}>
          {t.s}
        </div>
      )}
    </div>
  );
}
export const Mark = ({ size = 24, color = 'currentColor' }: { size?: number; color?: string }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
    <path d="M2 22V13h6v9zM9 22V8h6v14z" fill={color} />
    <path d="M16 22V2h6v20z" fill="#F0B41C" />
  </svg>
);
