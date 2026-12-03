import { Bar, BarChart, CartesianGrid, LabelList, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { dayLong, dayShort, money, moneyCompact, number, weekday } from '../lib/format';
import { cx } from './ui';

/*
 * Chart conventions (from the dataviz method):
 * - Series colors come from a validated categorical palette, in fixed order. They are NOT the app's
 *   emerald, because emerald means "in stock" here and status colors are never reused for series.
 * - Thin marks: bars <= 24px with 4px rounded data-ends, 2px lines; hairline solid grid; text in text inks.
 * - Every chart has a hover tooltip and a table view (orange/aqua are < 3:1 on white, so the table is required).
 */
export const SERIES = ['#257de0', '#f47230', '#00b894'];
const INK = { primary: '#0f172a', secondary: '#64748b', grid: '#e2e8f0', axis: '#cbd5e1' };

/** Payment methods keep the same color everywhere they appear (badges, report bar), whatever their rank. */
export const PAYMENT_METHODS = {
  cash: { label: 'Cash', color: SERIES[0] },
  'e-wallet': { label: 'E-wallet', color: SERIES[1] },
  card: { label: 'Card', color: SERIES[2] },
};

export function PaymentBadge({ method }) {
  const m = PAYMENT_METHODS[method] ?? { label: method, color: INK.secondary };
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700 ring-1 ring-inset ring-slate-500/15">
      <span className="size-1.5 rounded-full" style={{ background: m.color }} aria-hidden />
      {m.label}
    </span>
  );
}
const TICK = { fill: INK.secondary, fontSize: 12 };

/** Axis ticks: in full below 10,000, compact above. */
const tickFormatter = (max) => (v) => (max >= 10_000 ? moneyCompact(v) : `₱${number(Math.round(v))}`);

/** Round axis steps (1, 2, 2.5 or 5 × 10^n) from zero up past the largest value. */
function niceTicks(max, count = 4) {
  if (!(max > 0)) return [0, 1];
  const raw = max / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw);
  const ticks = [];
  for (let v = 0; v < max + step; v += step) ticks.push(v);
  return ticks;
}

function TooltipBox({ title, rows }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm shadow-sm">
      <p className="text-xs text-slate-500">{title}</p>
      {rows.map((r) => (
        <p key={r.name} className="mt-1 flex items-center gap-2">
          {r.color && <span className="h-0.5 w-3 shrink-0 rounded-full" style={{ background: r.color }} aria-hidden />}
          <span className="tabular font-semibold text-slate-900">{r.value}</span>
          <span className="text-slate-500">{r.name}</span>
        </p>
      ))}
    </div>
  );
}

/** Daily revenue as columns (single series, so no legend). Today's column carries its value. */
export function DailyRevenueColumns({ data, height = 260 }) {
  const max = Math.max(...data.map((d) => d.revenue), 0);
  const last = data.length - 1;
  const ticks = niceTicks(max);
  const today = data[last]?.date;
  return (
    <div style={{ height }} role="img" aria-label={`Revenue for the last ${data.length} days. Use the table view for exact values.`}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 24, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke={INK.grid} />
          <XAxis dataKey="date" tickFormatter={(d) => (d === today ? 'Today' : weekday(d))} tick={TICK} tickLine={false} axisLine={{ stroke: INK.axis }} />
          <YAxis domain={[0, ticks.at(-1)]} ticks={ticks} tickFormatter={tickFormatter(max)} tick={TICK} tickLine={false} axisLine={false} width={64} />
          <Tooltip
            cursor={{ fill: 'rgba(15, 23, 42, 0.04)' }}
            content={({ active, payload }) =>
              active && payload?.length ? (
                <TooltipBox
                  title={dayLong(payload[0].payload.date)}
                  rows={[
                    { name: 'revenue', value: money(payload[0].payload.revenue) },
                    { name: 'sales', value: number(payload[0].payload.transactions) },
                  ]}
                />
              ) : null
            }
          />
          <Bar dataKey="revenue" fill={SERIES[0]} radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false}>
            <LabelList
              dataKey="revenue"
              content={({ x, y, width, value, index }) =>
                index === last ? (
                  <text x={x + width / 2} y={y - 8} textAnchor="middle" fill={INK.primary} fontSize={12} fontWeight={600}>
                    {moneyCompact(value)}
                  </text>
                ) : null
              }
            />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

const TREND_SERIES = [
  { key: 'revenue', name: 'Revenue', color: SERIES[0] },
  { key: 'profit', name: 'Gross profit', color: SERIES[1] },
];

/** Revenue and profit per day on one ₱ axis, with a legend, end-of-line values and a crosshair tooltip. */
export function RevenueProfitLines({ data, height = 300 }) {
  const max = Math.max(...data.map((d) => d.revenue), 0);
  const last = data.length - 1;
  const ticks = niceTicks(max);
  return (
    <div>
      <ul className="mb-3 flex flex-wrap gap-4 text-sm text-slate-600" aria-label="Legend">
        {TREND_SERIES.map((s) => (
          <li key={s.key} className="flex items-center gap-2">
            <span className="h-0.5 w-4 rounded-full" style={{ background: s.color }} aria-hidden />
            {s.name}
          </li>
        ))}
      </ul>
      <div style={{ height }} role="img" aria-label="Daily revenue and gross profit. Use the table view for exact values.">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 8, right: 56, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke={INK.grid} />
            <XAxis dataKey="date" tickFormatter={dayShort} tick={TICK} tickLine={false} axisLine={{ stroke: INK.axis }} minTickGap={28} />
            <YAxis domain={[0, ticks.at(-1)]} ticks={ticks} tickFormatter={tickFormatter(max)} tick={TICK} tickLine={false} axisLine={false} width={64} />
            <Tooltip
              cursor={{ stroke: INK.axis, strokeWidth: 1 }}
              content={({ active, payload }) =>
                active && payload?.length ? (
                  <TooltipBox
                    title={dayLong(payload[0].payload.date)}
                    rows={[
                      ...TREND_SERIES.map((s) => ({ name: s.name.toLowerCase(), value: money(payload[0].payload[s.key]), color: s.color })),
                      { name: 'sales', value: number(payload[0].payload.transactions) },
                    ]}
                  />
                ) : null
              }
            />
            {TREND_SERIES.map((s) => (
              <Line
                key={s.key}
                type="monotone"
                dataKey={s.key}
                name={s.name}
                stroke={s.color}
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
                dot={false}
                activeDot={{ r: 4, stroke: '#ffffff', strokeWidth: 2 }}
                isAnimationActive={false}
              >
                <LabelList
                  dataKey={s.key}
                  content={({ x, y, value, index }) =>
                    index === last ? (
                      <text x={x + 8} y={y} dy={4} fill={INK.primary} fontSize={12} fontWeight={600}>
                        {moneyCompact(value)}
                      </text>
                    ) : null
                  }
                />
              </Line>
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

/** Ranked horizontal bars as a list: name, bar and figure per row (single hue, largest first). */
export function RankedBars({ rows, color = SERIES[0], format = money }) {
  const max = Math.max(...rows.map((r) => r.value), 1);
  return (
    <ul className="space-y-3.5">
      {rows.map((r) => (
        <li key={r.key}>
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 truncate font-medium text-slate-900">{r.label}</span>
            <span className="tabular shrink-0 font-semibold text-slate-900">{format(r.value)}</span>
          </div>
          <div className="mt-1.5 flex items-center gap-2">
            <div className="h-2 flex-1">
              <div className="h-full rounded-r-[4px]" style={{ width: `${Math.max((r.value / max) * 100, 1)}%`, background: color }} />
            </div>
            {r.sub && <span className="tabular w-24 shrink-0 text-right text-xs text-slate-500">{r.sub}</span>}
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Thin 8px segmented bar (no text); the rows beside it carry names and figures. */
export function SegmentedBar({ parts, label }) {
  const total = parts.reduce((s, p) => s + p.value, 0);
  if (total <= 0) return null;
  return (
    <div className="flex h-2 gap-0.5 overflow-hidden rounded-full" role="img" aria-label={label}>
      {parts
        .filter((p) => p.value > 0)
        .map((p) => (
          <div key={p.key} className="h-full" style={{ flexGrow: p.value, flexBasis: 0, background: p.color }} title={`${p.label}: ${Math.round((p.value / total) * 100)}%`} />
        ))}
    </div>
  );
}

/** Small Chart / Table switch for chart cards. */
export function ViewToggle({ value, onChange }) {
  return (
    <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-xs font-medium" role="radiogroup" aria-label="View">
      {['chart', 'table'].map((v) => (
        <button
          key={v}
          type="button"
          role="radio"
          aria-checked={value === v}
          onClick={() => onChange(v)}
          className={cx(
            'cursor-pointer rounded-md px-2.5 py-1 capitalize transition-colors duration-150',
            value === v ? 'bg-white text-slate-900 ring-1 ring-slate-200' : 'text-slate-600 hover:text-slate-900',
          )}
        >
          {v}
        </button>
      ))}
    </div>
  );
}
