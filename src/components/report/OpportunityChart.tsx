import { useEffect, useRef, useState } from "react";
import { Bar, BarChart, CartesianGrid, Cell, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { usd } from "@/lib/format";

const colors = ["var(--dash-chart-a)", "var(--dash-chart-b)", "var(--dash-chart-c)", "var(--dash-chart-d)", "var(--dash-chart-e)"];
const compact = (value: number) => value >= 1000 ? `$${Number((value / 1000).toFixed(1))}k` : usd(value);
function lines(text: string, max: number) {
  const result: string[] = [];
  for (const word of text.split(" ")) {
    const last = result.length - 1;
    if (last >= 0 && `${result[last]} ${word}`.length <= max) result[last] += ` ${word}`;
    else result.push(word);
  }
  return result;
}
function WrappedTick({ x = 0, y = 0, payload, horizontal = false }: { x?: number; y?: number; payload?: { value: string }; horizontal?: boolean }) {
  const text = payload?.value ?? "";
  const wrapped = lines(text, horizontal ? 25 : 23);
  return <text x={x} y={y} textAnchor={horizontal ? "end" : "middle"} fill="var(--dash-muted)" fontSize={11}><title>{text}</title>{wrapped.map((line, i) => <tspan key={i} x={x} dy={i === 0 ? (horizontal ? -(wrapped.length - 1) * 6 : 14) : 13}>{line}</tspan>)}</text>;
}
export function OpportunityChart({ data, onOpen }: { data: { name: string; value: number }[]; onOpen: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => { if (entry) setWidth(entry.contentRect.width); });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const horizontal = width > 0 && (width / data.length < 145 || data.some(d => lines(d.name, 23).length > 2));
  const height = horizontal ? Math.max(280, data.length * 66) : 300;
  return <div ref={ref} className="opportunity-chart" role="group" aria-label="Revenue opportunity by area"><ResponsiveContainer width="100%" height={height}><BarChart data={data} layout={horizontal ? "vertical" : "horizontal"} margin={{ top: 28, left: 0, right: horizontal ? 65 : 15, bottom: horizontal ? 5 : 30 }} barCategoryGap="25%"><CartesianGrid vertical={false} stroke="var(--dash-line)" /><XAxis xAxisId={0} hide={false} orientation="bottom" scale="auto" allowDataOverflow={false} type={horizontal ? "number" : "category"} dataKey={horizontal ? undefined : "name"} interval={horizontal ? "preserveStartEnd" : 0} height={horizontal ? 30 : 55} tickFormatter={horizontal ? compact : undefined} tick={horizontal ? { fill: "var(--dash-muted)", fontSize: 11 } : <WrappedTick />} axisLine={false} tickLine={false} /><YAxis yAxisId={0} hide={false} orientation="left" scale="auto" allowDataOverflow={false} type={horizontal ? "category" : "number"} dataKey={horizontal ? "name" : undefined} width={horizontal ? Math.min(175, Math.max(120, width * .36)) : 55} tickFormatter={horizontal ? undefined : compact} tick={horizontal ? <WrappedTick horizontal /> : { fill: "var(--dash-muted)", fontSize: 11 }} axisLine={false} tickLine={false} /><Tooltip cursor={{ fill: "var(--workspace-panel)" }} contentStyle={{ background: "var(--dash-surface)", border: "1px solid var(--dash-line)", borderRadius: 12, color: "var(--dash-ink)" }} formatter={v => usd(v)} /><Bar dataKey="value" name="Opportunity" radius={horizontal ? [0, 5, 5, 0] : [5, 5, 0, 0]} maxBarSize={38} isAnimationActive={false} onClick={onOpen} cursor="pointer"><LabelList dataKey="value" position={horizontal ? "right" : "top"} formatter={compact} fill="var(--dash-ink)" fontSize={11} />{data.map((d, i) => <Cell key={d.name} fill={colors[i % colors.length]} />)}</Bar></BarChart></ResponsiveContainer></div>;
}