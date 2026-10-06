import { useId } from "react";
import { Area, AreaChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { num } from "@/lib/format";

const colors = ["var(--dash-chart-a)", "var(--dash-chart-b)", "var(--dash-chart-d)", "var(--dash-chart-e)"];
const tooltipStyle = { background: "var(--dash-surface)", border: "1px solid var(--dash-line)", borderRadius: 8, color: "var(--dash-ink)" };
export function AdminActivity({ funnel, week }: { funnel: Record<string, number>; week: { signups: number; uploads: number; reports_delivered: number; tier2_requests: number } }) {
  const id = useId().replace(/:/g, "");
  const stages = [["signed_up", "Signed up"], ["baa_signed", "BAA"], ["data_uploaded", "Uploaded"], ["report_delivered", "Report"], ["call_booked", "Booked"], ["tier2", "Tier 2"]].map(([key, name]) => ({ name, value: funnel[key] ?? 0 }));
  const activity = [{ name: "Signups", value: week.signups }, { name: "Uploads", value: week.uploads }, { name: "Reports", value: week.reports_delivered }, { name: "Tier 2 requests", value: week.tier2_requests }];
  const total = activity.reduce((sum, row) => sum + row.value, 0);
  return <div className="admin-chart-row">
    <section className="dash-panel"><div className="admin-panel-heading"><h2>Practice funnel</h2><span>All time · practices</span></div>
      <div className="admin-area-chart"><ResponsiveContainer><AreaChart data={stages} margin={{ top: 14, right: 12, left: -26, bottom: 0 }}>
        <defs><linearGradient id={`${id}-area`} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--dash-chart-a)" stopOpacity={0.25} /><stop offset="100%" stopColor="var(--dash-chart-a)" stopOpacity={0} /></linearGradient></defs>
        <CartesianGrid vertical={false} stroke="var(--dash-line)" /><XAxis dataKey="name" tick={{ fill: "var(--dash-muted)", fontSize: 11 }} axisLine={false} tickLine={false} interval={0} /><YAxis allowDecimals={false} tick={{ fill: "var(--dash-muted)", fontSize: 11 }} axisLine={false} tickLine={false} /><Tooltip contentStyle={tooltipStyle} /><Area type="monotone" dataKey="value" name="Practices" stroke="var(--dash-chart-a)" strokeWidth={3} fill={`url(#${id}-area)`} dot={{ r: 3 }} isAnimationActive={false} />
      </AreaChart></ResponsiveContainer></div>
    </section>
    <section className="dash-panel"><div className="admin-panel-heading"><h2>Activity</h2><span>This week</span></div><div className="admin-activity-body">
      <div className="admin-donut"><ResponsiveContainer><PieChart><Pie data={total ? activity : [{ name: "No activity", value: 1 }]} dataKey="value" innerRadius="76%" outerRadius="92%" paddingAngle={total ? 5 : 0} stroke="none" isAnimationActive={false}>{(total ? activity : [{ name: "No activity", value: 1 }]).map((row, i) => <Cell key={row.name} fill={total ? colors[i] : "var(--dash-line)"} />)}</Pie>{total > 0 && <Tooltip contentStyle={tooltipStyle} />}</PieChart></ResponsiveContainer><div className="admin-donut-label"><strong>{num(total)}</strong><span>events</span></div></div>
      <ul className="admin-activity-legend">{activity.map((row, i) => <li key={row.name}><i className={`dash-dot dash-dot-${[0, 1, 3, 4][i]}`} /><span>{row.name}</span><strong>{num(row.value)}</strong></li>)}</ul>
    </div></section>
  </div>;
}