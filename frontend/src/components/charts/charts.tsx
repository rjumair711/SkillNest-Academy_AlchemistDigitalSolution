import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

/** Validated categorical order (colour-vision safe with gaps and labelled values). Do not reorder. */
export const CHART_COLORS = ['#5546E8', '#16A36A', '#E08A1E', '#3995DB', '#E65353'];
const OTHER = '#9AA1B4';
const tick = { fill: '#5F687D', fontSize: 12 };
export interface Point { label: string; value: number }
type Fmt = (n: number) => string;
const plain: Fmt = (n) => n.toLocaleString('en-US');

function Tip({ active, payload, label, format = plain, name }: { active?: boolean; payload?: readonly { value?: unknown; name?: unknown }[]; label?: unknown; format?: Fmt; name?: string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-line bg-white px-3 py-2 shadow-pop">
      <p className="text-xs text-muted">{String(label ?? payload[0]!.name ?? '')}</p>
      <p className="text-sm font-semibold">{format(Number(payload[0]!.value))}{name && <span className="font-normal text-muted"> {name}</span>}</p>
    </div>
  );
}

function DataFallback({ data, caption, format }: { data: Point[]; caption: string; format: Fmt }) {
  return (
    <table className="sr-only">
      <caption>{caption}</caption>
      <tbody>{data.map((d, i) => <tr key={i}><th scope="row">{d.label}</th><td>{format(d.value)}</td></tr>)}</tbody>
    </table>
  );
}

interface SeriesProps { data: Point[]; name: string; height?: number; format?: Fmt; domain?: [number, number] }

export function TrendChart({ data, name, height = 240, format = plain, domain }: SeriesProps) {
  return (
    <div className="relative">
      <div style={{ height }} aria-hidden>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }} accessibilityLayer={false}>
            <CartesianGrid vertical={false} stroke="#EEF0F5" />
            <XAxis dataKey="label" tick={tick} axisLine={false} tickLine={false} minTickGap={24} />
            <YAxis tick={tick} axisLine={false} tickLine={false} allowDecimals={false} domain={domain} tickFormatter={format} width={52} />
            <Tooltip cursor={{ stroke: '#C5C9D6' }} content={(p) => <Tip active={p.active} payload={p.payload} label={p.label} format={format} name={name} />} />
            <Area isAnimationActive={false} dataKey="value" stroke="#5546E8" strokeWidth={2} fill="#5546E8" fillOpacity={0.08} activeDot={{ r: 5, stroke: '#fff', strokeWidth: 2 }} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <DataFallback data={data} caption={name} format={format} />
    </div>
  );
}

export function ColumnChart({ data, name, height = 240, format = plain, domain }: SeriesProps) {
  return (
    <div className="relative">
      <div style={{ height }} aria-hidden>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} accessibilityLayer={false}>
            <CartesianGrid vertical={false} stroke="#EEF0F5" />
            <XAxis dataKey="label" tick={tick} axisLine={false} tickLine={false} />
            <YAxis tick={tick} axisLine={false} tickLine={false} allowDecimals={false} domain={domain} tickFormatter={format} width={52} />
            <Tooltip cursor={{ fill: '#F7F8FC' }} content={(p) => <Tip active={p.active} payload={p.payload} label={p.label} format={format} name={name} />} />
            <Bar isAnimationActive={false} dataKey="value" fill="#5546E8" radius={[4, 4, 0, 0]} maxBarSize={24} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <DataFallback data={data} caption={name} format={format} />
    </div>
  );
}

export function DonutChart({ data, centerLabel, colors = CHART_COLORS }: { data: Point[]; centerLabel: string; colors?: string[] }) {
  const total = data.reduce((a, d) => a + d.value, 0);
  const color = (i: number) => colors[i] ?? OTHER;
  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row">
      <div className="relative h-[168px] w-[168px] shrink-0" aria-hidden>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart accessibilityLayer={false}>
            <Pie isAnimationActive={false} data={data} dataKey="value" nameKey="label" innerRadius={56} outerRadius={80} stroke="#fff" strokeWidth={2}>
              {data.map((_, i) => <Cell key={i} fill={color(i)} />)}
            </Pie>
            <Tooltip content={(p) => <Tip active={p.active} payload={p.payload} />} />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-display text-2xl font-bold">{total}</span><span className="text-xs text-muted">{centerLabel}</span>
        </div>
      </div>
      <ul className="w-full min-w-0 space-y-2.5 text-[13px]">
        {data.map((d, i) => (
          <li key={d.label} className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ background: color(i) }} />
            <span className="min-w-0 flex-1 truncate" title={d.label}>{d.label}</span>
            <span className="font-semibold tabular-nums">{d.value}</span>
            <span className="w-9 text-right text-xs text-muted tabular-nums">{total ? Math.round((d.value / total) * 100) : 0}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
