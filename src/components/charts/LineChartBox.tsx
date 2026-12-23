"use client";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useSyncExternalStore } from "react";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;
// "2026-07-17" reads better as "17 Jul" on an axis, or "Jul '26" when the chart spans over a year.
export const dateTick = (v: unknown, long = false) => {
  const m = typeof v === "string" ? ISO.exec(v) : null;
  if (!m) return String(v);
  return long ? `${MONTHS[+m[2] - 1]} '${m[1].slice(2)}` : `${+m[3]} ${MONTHS[+m[2] - 1]}`;
};
const spansYear = (data: Record<string, unknown>[], x: string) => {
  const a = data[0]?.[x], b = data.at(-1)?.[x];
  return typeof a === "string" && typeof b === "string" && ISO.test(a) && ISO.test(b) && Math.abs(Date.parse(b) - Date.parse(a)) > 330 * 864e5;
};

const MQ = "(prefers-reduced-motion: reduce)";
const subscribe = (cb: () => void) => { const m = window.matchMedia(MQ); m.addEventListener("change", cb); const o = new MutationObserver(cb); o.observe(document.documentElement, { attributes: true, attributeFilter: ["data-motion"] }); return () => { m.removeEventListener("change", cb); o.disconnect(); }; };
const reducedMotion = () => window.matchMedia(MQ).matches || document.documentElement.dataset.motion === "reduce";


export type LineDef = { key: string; name: string; color: string; dashed?: boolean };
const tip = { contentStyle: { background: "var(--panel)", border: "1px solid var(--line)", borderRadius: 8, fontSize: 12 }, labelStyle: { color: "var(--fg)" } };

export function LineChartBox({ data, x, lines, height = 300, unit = "", area = false, numericX = false, markers = [] }: { data: Record<string, unknown>[]; x: string; lines: LineDef[]; height?: number | `${number}%`; unit?: string; area?: boolean; numericX?: boolean; markers?: { x: string; label: string }[] }) {
  const C = area ? AreaChart : LineChart;
  const still = useSyncExternalStore(subscribe, reducedMotion, () => false);
  const recent = data.slice(-30);
  return (
    <div className={typeof height === "string" ? "h-full" : undefined}>
    <div aria-hidden="true" className={typeof height === "string" ? "h-full" : undefined}>
    <ResponsiveContainer width="100%" height={height}>
      <C data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }} accessibilityLayer={false}>
        <CartesianGrid stroke="var(--grid)" vertical={false} />
        <XAxis dataKey={x} stroke="var(--muted)" fontSize={11} tickLine={false} type={numericX ? "number" : "category"} domain={numericX ? ["dataMin", "dataMax"] : undefined} minTickGap={24} tickFormatter={(v) => dateTick(v, spansYear(data, x))} />
        <YAxis stroke="var(--muted)" fontSize={11} tickLine={false} width={56} unit={unit} domain={["auto", "auto"]} />
        <Tooltip {...tip} />
        {lines.length > 1 && <Legend wrapperStyle={{ fontSize: 12 }} />}
        {markers.map((m) => {
          // Labels near the right edge sit to the left of their line so they aren't cut off.
          const right = data.findIndex((r) => r[x] === m.x) > data.length * 0.6;
          return <ReferenceLine key={m.x} x={m.x} stroke="#f43f5e" strokeDasharray="3 3" label={{ value: m.label, position: right ? "insideTopRight" : "insideTopLeft", fill: "#f43f5e", fontSize: 10 }} />;
        })}
        {lines.map((l) =>
          area ? (
            <Area key={l.key} dataKey={l.key} name={l.name} stroke={l.color} fill={l.color + "33"} type="monotone" dot={false} connectNulls isAnimationActive={!still} />
          ) : (
            <Line key={l.key} dataKey={l.key} name={l.name} stroke={l.color} strokeDasharray={l.dashed ? "4 4" : undefined} type="monotone" dot={numericX} strokeWidth={2} connectNulls isAnimationActive={!still} />
          ),
        )}
      </C>
    </ResponsiveContainer>
    </div>
    <div className="sr-only"><table>
      <caption>Chart data{data.length > recent.length ? `, latest ${recent.length} of ${data.length} points` : ""}{markers.length ? `. Marked events: ${markers.map((m) => `${m.label} (${m.x})`).join("; ")}` : ""}</caption>
      <thead><tr><th scope="col">{x}</th>{lines.map((l) => <th key={l.key} scope="col">{l.name}</th>)}</tr></thead>
      <tbody>{recent.map((r, n) => <tr key={n}><th scope="row">{String(r[x] ?? "")}</th>{lines.map((l) => <td key={l.key}>{r[l.key] == null ? "" : `${String(r[l.key])}${unit}`}</td>)}</tr>)}</tbody>
    </table></div>
    </div>
  );
}

export function BarChartBox({ data, x, bars, height = 300, unit = "" }: { data: Record<string, unknown>[]; x: string; bars: LineDef[]; height?: number; unit?: string }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
        <CartesianGrid stroke="var(--grid)" vertical={false} />
        <XAxis dataKey={x} stroke="var(--muted)" fontSize={11} tickLine={false} />
        <YAxis stroke="var(--muted)" fontSize={11} tickLine={false} width={56} unit={unit} />
        <Tooltip {...tip} />
        {bars.length > 1 && <Legend wrapperStyle={{ fontSize: 12 }} />}
        {bars.map((b) => <Bar key={b.key} dataKey={b.key} name={b.name} fill={b.color} radius={[3, 3, 0, 0]} />)}
      </BarChart>
    </ResponsiveContainer>
  );
}
