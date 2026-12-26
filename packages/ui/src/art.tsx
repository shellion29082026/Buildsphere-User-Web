import type { ReactNode } from 'react';
type Task = { floor?: string; trade?: string; done?: number; status?: string; [k: string]: any };
const level = (f?: string) => {
  const m = /^(?:floor\s*)?(g|ground|\d{1,2})$/i.exec((f ?? '').trim());
  return m ? (/^g/i.test(m[1]) ? 0 : +m[1]) : undefined;
};
export type Progress = { trades: string[]; top: number; cell: (floor: number, trade: string) => string };
/** One row per floor and one column per trade, worked out from the project's own tasks. */
export function byFloor(tasks: Task[]): Progress | undefined {
  const l = tasks.filter((t) => level(t.floor) !== undefined && t.trade);
  const floors = new Set(l.map((t) => level(t.floor)));
  if (floors.size < 2) return;
  return {
    trades: [...new Set(l.map((t) => t.trade!))].slice(0, 7),
    top: Math.max(...(floors as Set<number>)),
    cell: (f, trade) => {
      const own = l.filter((t) => level(t.floor) === f && t.trade === trade);
      return !own.length
        ? 'No task'
        : own.every((t) => t.status === 'Done')
          ? 'Complete'
          : own.some((t) => (t.done ?? 0) > 0 || t.status !== 'To do')
            ? 'In progress'
            : 'Not started';
    },
  };
}
const Hatch = () => (
  <defs>
    <pattern id="hz" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <rect width="8" height="8" fill="#FBE3A0" />
      <rect width="4" height="8" fill="#F0B41C" />
    </pattern>
  </defs>
);
const fills: Record<string, string> = {
  Complete: '#0E5A47',
  'In progress': 'url(#hz)',
  'Not started': '#fff',
  'No task': '#EDF1EF',
};
export function Elevation({
  p,
  w = 590,
  h = 560,
  onPick,
}: {
  p: Progress;
  w?: number;
  h?: number;
  onPick?: (floor: number, trade: string) => void;
}) {
  const lx = 30,
    ty = 22,
    floors = p.top + 1,
    fw = (w - lx - 4) / p.trades.length,
    fh = (h - ty - 12) / floors;
  return (
    <svg
      className="elev"
      viewBox={`0 0 ${w} ${h}`}
      role={onPick ? 'group' : 'img'}
      aria-label="Progress by floor and trade"
    >
      <Hatch />
      {p.trades.map((t, k) => (
        <text key={t} x={lx + k * fw + fw / 2} y={13} textAnchor="middle" fontSize={12} fontWeight={600}>
          {t}
        </text>
      ))}
      {Array.from({ length: floors }, (_, f) => {
        const y = ty + (floors - 1 - f) * fh;
        return (
          <g key={f}>
            <text x={lx - 7} y={y + fh / 2 + 4} textAnchor="end" fontSize={12} fill="#55655F">
              {f || 'G'}
            </text>
            {p.trades.map((t, k) => {
              const s = p.cell(f, t);
              const pick = onPick && {
                role: 'button',
                tabIndex: 0,
                'aria-label': `Floor ${f || 'G'}, ${t}: ${s}`,
                onClick: () => onPick(f, t),
                onKeyDown: (e: any) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onPick(f, t);
                  }
                },
              };
              return (
                <rect
                  key={t}
                  x={lx + k * fw + 1.5}
                  y={y + 1.5}
                  width={fw - 3}
                  height={fh - 3}
                  fill={fills[s]}
                  stroke={s === 'Not started' ? '#B4C0BC' : 'none'}
                  {...pick}
                />
              );
            })}
          </g>
        );
      })}
      <path d={`M${lx - 4} ${h - 9}H${w}`} stroke="#18231F" strokeWidth={3} />
    </svg>
  );
}
/** A drawing of a building filled to the project's percentage. */
export function Tower({ pct, w = 170, h = 260 }: { pct: number; w?: number; h?: number }) {
  const n = 14,
    fh = (h - 16) / n,
    fw = (w - 8) / 4,
    full = (pct / 100) * n * 4;
  return (
    <svg className="elev" viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`${pct}% built`}>
      <Hatch />
      {Array.from({ length: n * 4 }, (_, i) => {
        const f = Math.floor(i / 4);
        return (
          <rect
            key={i}
            x={4 + (i % 4) * fw + 1.5}
            y={h - 12 - (f + 1) * fh + 1.5}
            width={fw - 3}
            height={fh - 3}
            fill={i + 1 <= full ? '#0E5A47' : i < full ? 'url(#hz)' : '#fff'}
            stroke={i < full ? 'none' : '#B4C0BC'}
          />
        );
      })}
      <path d={`M0 ${h - 9}H${w}`} stroke="#18231F" strokeWidth={3} />
    </svg>
  );
}
const Key = ({ c, children, style }: { c?: string; children: string; style?: object }) => (
  <span className="row" style={{ gap: 6 }}>
    <i className={c} style={{ width: 13, height: 13, ...style }} />
    {children}
  </span>
);
export const ElevationKey = () => (
  <div className="row small wrap">
    <Key style={{ background: 'var(--net)' }}>Complete</Key>
    <Key c="hatch">In progress</Key>
    <Key style={{ border: '1px solid #B4C0BC' }}>Not started</Key>
    <Key style={{ background: '#EDF1EF' }}>No task</Key>
  </div>
);
/** Drawn picture for the public pages. */
export function Scene({
  v = 0,
  children,
  label = 'Example site picture',
}: {
  v?: number;
  children?: ReactNode;
  label?: string;
}) {
  const sky = ['#C9D9DE', '#DCE3DF', '#E9DCC3', '#BFD0D9'][v % 4],
    fl = 4 + (v % 3),
    x0 = 70 + ((v * 14) % 60),
    bw = 200 - (v % 3) * 18,
    fh = 30,
    step = (bw - 8) / 4,
    top = 210 - fl * fh;
  return (
    <svg viewBox="0 0 400 250" role="img" aria-label={label}>
      <rect width="400" height="250" fill={sky} />
      {Array.from({ length: fl }, (_, f) => {
        const y = 210 - f * fh;
        return (
          <g key={f}>
            <rect x={x0 - 5} y={y - fh} width={bw + 10} height="6" fill="#8A938F" />
            {[0, 1, 2, 3, 4].map((c) => (
              <g key={c}>
                <rect x={x0 + c * step} y={y - fh} width="8" height={fh} fill="#A3ABA7" />
                {c < 4 && f < fl - 2 + (v % 2) && (
                  <rect
                    x={x0 + c * step + 8}
                    y={y - fh + 6}
                    width={step - 8}
                    height={fh - 6}
                    fill={(c + f + v) % 3 ? '#B4694C' : '#4A5A54'}
                  />
                )}
              </g>
            ))}
          </g>
        );
      })}
      {[0, 1, 2, 3, 4].map((c) => (
        <path key={c} d={`M${x0 + 3 + c * step} ${top}v-14m4 14v-11`} stroke="#6B4B3A" strokeWidth="1.5" />
      ))}
      {v % 2 === 0 && (
        <rect x={x0 + bw * 0.55} y={top + 6} width={bw * 0.45 + 8} height={fl * fh - 6} fill="#0E6B52" opacity=".72" />
      )}
      <path
        d="M335 210V28M343 210V28M335 45l8 14-8 14 8 14-8 14 8 14-8 14 8 14-8 14 8 14-8 14 8 14M190 32H385M339 14L200 32M339 14l44 18M339 14v14"
        stroke="#D09A12"
        strokeWidth="2.5"
        fill="none"
      />
      <path d={`M225 32v${40 + (v % 6) * 6}`} stroke="#333" />
      <path d="M0 208L400 205V250H0z" fill="#A98F72" />
      <path d="M0 232q60-20 110 0t130 4 160-8v24H0z" fill="#8F775D" />
      {children}
    </svg>
  );
}
export const Person = ({ x, y, s = 0.85, hat = true }: { x: number; y: number; s?: number; hat?: boolean }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <circle cx="0" cy="-34" r="6" fill="#7A5238" />
    {hat ? <path d="M-8-35a8 8 0 0 1 16 0z" fill="#F0B41C" /> : <path d="M-6-36a6 5 0 0 1 12 0z" fill="#221a16" />}
    <path d="M-8-27H8V-8H-8z" fill="#E0641F" />
    <path d="M-7-8h6V10h-6zM1-8h6V10H1z" fill="#2F3D4A" />
  </g>
);
/** Grouped columns with values above each bar. */
export function Columns({
  labels,
  series,
  unit,
  height = 220,
}: {
  labels: string[];
  series: { name: string; color: string; values: number[] }[];
  unit: string;
  height?: number;
}) {
  const W = Math.max(480, labels.length * 58),
    gw = W / labels.length,
    max = Math.max(...series.flatMap((s) => s.values), 1),
    bw = Math.min(42, (gw - 14) / series.length),
    base = height - 26;
  return (
    <div>
      <div className="scroll">
        <svg
          viewBox={`0 0 ${W} ${height}`}
          style={{ width: '100%', minWidth: 420, maxWidth: W * 1.3, display: 'block' }}
          role="img"
          aria-label={`${series.map((s) => s.name).join(' and ')} by ${labels[0]} to ${labels.at(-1)}, ${unit}`}
        >
          {labels.map((l, i) => (
            <g key={i}>
              {series.map((s, k) => {
                const h = (s.values[i] / max) * (base - 24),
                  x = i * gw + (gw - bw * series.length) / 2 + k * bw;
                return (
                  <g key={k}>
                    <rect x={x} y={base - h} width={bw - 3} height={h} fill={s.color} />
                    <text x={x + (bw - 3) / 2} y={base - h - 6} textAnchor="middle" fontSize="12" fontWeight="600">
                      {+s.values[i].toFixed(2)}
                    </text>
                  </g>
                );
              })}
              <text x={i * gw + gw / 2} y={height - 8} textAnchor="middle" fontSize="12.5" fill="#55655F">
                {l}
              </text>
            </g>
          ))}
          <path d={`M0 ${base}H${W}`} stroke="#84938D" />
        </svg>
      </div>
      <div className="row small wrap" style={{ marginTop: 8 }}>
        {series.map((s) => (
          <Key key={s.name} style={{ background: s.color }}>{`${s.name}, ${unit}`}</Key>
        ))}
      </div>
    </div>
  );
}
export const HBars = ({ items, fmt }: { items: [string, number][]; fmt: (n: number) => string }) => {
  const max = Math.max(...items.map((x) => Math.abs(x[1])), 1);
  return (
    <div className="col" style={{ gap: 12 }}>
      {items.map(([a, b]) => (
        <div key={a}>
          <div className="row between small" style={{ marginBottom: 4 }}>
            <span>{a}</span>
            <b>{fmt(b)}</b>
          </div>
          <div className="bar" style={{ height: 14 }}>
            <i style={{ width: `${(Math.abs(b) / max) * 100}%` }} />
          </div>
        </div>
      ))}
    </div>
  );
};
