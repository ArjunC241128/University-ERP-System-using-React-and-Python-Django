/**
 * Chart cards (Recharts). One look everywhere:
 *   categorical colours in a fixed order from a validated palette · 24px bars with 4px rounded tops
 *   2px lines with ringed dots · hairline solid gridlines · values shown on hover, never on every point
 *   legend only when there are two or more series · text always in slate, never in the series colour
 */
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { BarChart3 } from "lucide-react";
import { fmtCompact } from "../lib/format";
import { Card, EmptyState } from "./ui";

// Reference palette, in its validated order (never cycled). Slot 1 is the brand blue.
export const SERIES = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17", "#6a4ce2", "#ec4647"];

const AXIS = { fontSize: 14, fill: "#64748b" };
const GRID = "#e2e8f0";

function ChartTooltip({ active, payload, label, format }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-4 py-3 shadow-lg">
      {(label ?? payload[0]?.payload?.name) !== undefined && (
        <p className="mb-1 text-base font-semibold text-slate-900">{label ?? payload[0].payload.name}</p>
      )}
      {payload.map((p) => (
        <p key={p.dataKey ?? p.name} className="flex items-center gap-2 text-base text-slate-600">
          <span className="h-2.5 w-2.5 rounded-sm" style={{ background: p.color || p.payload?.fill }} />
          {p.name}: <span className="font-semibold text-slate-900">{format ? format(p.value) : p.value}</span>
        </p>
      ))}
    </div>
  );
}

function Legend({ items }) {
  if (items.length < 2) return null;
  return (
    <ul className="mt-4 flex flex-wrap justify-center gap-x-6 gap-y-2">
      {items.map((it) => (
        <li key={it.name} className="flex items-center gap-2 text-base text-slate-600">
          <span className="h-3 w-3 rounded-sm" style={{ background: it.color }} /> {it.name}
        </li>
      ))}
    </ul>
  );
}

function ChartShell({ title, subtitle, data, children, legend = [], height = 280, overlay, footer }) {
  const empty = !data || data.length === 0;
  return (
    <Card title={title} subtitle={subtitle}>
      {empty ? (
        <EmptyState icon={BarChart3} title="Nothing to chart yet" text="Numbers appear here once there is activity." />
      ) : (
        <>
          <div className="relative" style={{ height }}>
            <ResponsiveContainer width="100%" height="100%">
              {children}
            </ResponsiveContainer>
            {overlay}
          </div>
          <Legend items={legend} />
          {footer}
        </>
      )}
    </Card>
  );
}

const margin = { top: 8, right: 8, left: -8, bottom: 0 };

export function BarCard({ title, subtitle, data, xKey, series, format, height, xFormat }) {
  return (
    <ChartShell title={title} subtitle={subtitle} data={data} height={height} legend={series.map((s) => ({ name: s.name, color: s.color }))}>
      <BarChart data={data} margin={margin} barCategoryGap="30%">
        <CartesianGrid stroke={GRID} vertical={false} />
        <XAxis dataKey={xKey} tick={AXIS} tickLine={false} axisLine={{ stroke: GRID }} interval={0} tickFormatter={xFormat} />
        <YAxis tick={AXIS} tickLine={false} axisLine={false} tickFormatter={fmtCompact} allowDecimals={false} width={48} />
        <Tooltip cursor={{ fill: "#f1f5f9" }} content={<ChartTooltip format={format} />} />
        {series.map((s, i) => (
          <Bar
            key={s.key}
            dataKey={s.key}
            name={s.name}
            fill={s.color}
            stackId={series.length > 1 ? "a" : undefined}
            maxBarSize={24}
            radius={i === series.length - 1 || series.length === 1 ? [4, 4, 0, 0] : 0}
            stroke="#ffffff"
            strokeWidth={series.length > 1 ? 1 : 0}
          />
        ))}
      </BarChart>
    </ChartShell>
  );
}

export function LineCard({ title, subtitle, data, xKey, series, format, area = false, yDomain, height }) {
  const Chart = area ? AreaChart : LineChart;
  return (
    <ChartShell title={title} subtitle={subtitle} data={data} height={height} legend={series.map((s) => ({ name: s.name, color: s.color }))}>
      <Chart data={data} margin={{ ...margin, right: 16 }}>
        <CartesianGrid stroke={GRID} vertical={false} />
        <XAxis dataKey={xKey} tick={AXIS} tickLine={false} axisLine={{ stroke: GRID }} />
        <YAxis tick={AXIS} tickLine={false} axisLine={false} tickFormatter={fmtCompact} width={48} domain={yDomain} />
        <Tooltip cursor={{ stroke: "#cbd5e1" }} content={<ChartTooltip format={format} />} />
        {series.map((s) =>
          area ? (
            <Area
              key={s.key}
              type="monotone"
              dataKey={s.key}
              name={s.name}
              stroke={s.color}
              strokeWidth={2}
              fill={s.color}
              fillOpacity={0.1}
              dot={{ r: 4, fill: s.color, stroke: "#ffffff", strokeWidth: 2 }}
              activeDot={{ r: 6, fill: s.color, stroke: "#ffffff", strokeWidth: 2 }}
            />
          ) : (
            <Line
              key={s.key}
              type="monotone"
              dataKey={s.key}
              name={s.name}
              stroke={s.color}
              strokeWidth={2}
              dot={{ r: 4, fill: s.color, stroke: "#ffffff", strokeWidth: 2 }}
              activeDot={{ r: 6, fill: s.color, stroke: "#ffffff", strokeWidth: 2 }}
            />
          )
        )}
      </Chart>
    </ChartShell>
  );
}

export function DonutCard({ title, subtitle, data, format = (v) => v, centerFormat, centerLabel, colors = SERIES }) {
  const total = (data || []).reduce((sum, d) => sum + d.value, 0);
  const shown = total > 0 ? data : [];
  return (
    <ChartShell
      title={title}
      subtitle={subtitle}
      data={shown}
      height={220}
      overlay={
        centerLabel && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-2xl font-bold text-slate-900">{(centerFormat || format)(total)}</span>
            <span className="text-base text-slate-500">{centerLabel}</span>
          </div>
        )
      }
      footer={shown.length > 0 && <DonutLegend data={shown} format={format} colors={colors} />}
    >
      <PieChart>
        <Tooltip content={<ChartTooltip format={format} />} />
        <Pie data={shown} dataKey="value" nameKey="name" innerRadius={68} outerRadius={100} paddingAngle={2} stroke="#ffffff" strokeWidth={2}>
          {shown.map((d, i) => (
            <Cell key={d.name} fill={colors[i % colors.length]} />
          ))}
        </Pie>
      </PieChart>
    </ChartShell>
  );
}

/** Legend with values, shown under a donut (outside the chart so it never overlaps). */
export function DonutLegend({ data, format = (v) => v, colors = SERIES }) {
  const total = data.reduce((s, d) => s + d.value, 0) || 1;
  return (
    <ul className="mt-4 space-y-2">
      {data.map((d, i) => (
        <li key={d.name} className="flex items-center justify-between text-base text-slate-600">
          <span className="flex items-center gap-2">
            <span className="h-3 w-3 rounded-sm" style={{ background: colors[i % colors.length] }} /> {d.name}
          </span>
          <span className="font-semibold text-slate-900">
            {format(d.value)} <span className="font-normal text-slate-500">({Math.round((d.value / total) * 100)}%)</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
