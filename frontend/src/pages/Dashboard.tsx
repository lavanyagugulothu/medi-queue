import { Link } from "react-router-dom";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { api } from "../services/api";
import { usePolling } from "../hooks/usePolling";
import { CategoryBadge, Empty, ErrorBox, Kpi, PageHeader, Section, SignalBar } from "../components/ui";
import DemoControls from "../components/DemoControls";
import { ACTION_LABEL, CHART_COLORS, clock, timeAgo } from "../utils/format";
import type { AuditItem, Category } from "../types";

const Feed = ({ items, empty }: { items: AuditItem[]; empty: string }) => items.length === 0 ? <p className="py-4 text-sm text-navy-500">{empty}</p> : (
  <ul className="divide-y divide-navy-100">{items.map((a) => (
    <li key={a.id} className="flex items-start justify-between gap-3 py-2 text-sm"><div className="min-w-0"><span className="font-medium">{a.patient_id && <Link to={`/patients/${a.patient_id}`} className="text-brand hover:underline">{a.patient_id} </Link>}{ACTION_LABEL(a.action)}</span>
      <p className="truncate text-xs text-navy-500">{a.detail} · {a.staff}</p></div><span className="shrink-0 text-xs text-navy-300">{timeAgo(a.created_at)}</span></li>))}</ul>);

export default function Dashboard() {
  const { data: s, error, reload } = usePolling(api.stats);
  const k = s?.kpis;
  return (
    <>
      <PageHeader title="Emergency department overview" sub="Staff-review queue built from available observations. Every patient shown is simulated."><DemoControls onDone={reload} /></PageHeader>
      <ErrorBox msg={error} />
      <div className="mt-2 grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
        <Kpi label="Registered patients" value={k?.total ?? 0} /><Kpi label="Awaiting review" value={k?.awaiting_review ?? 0} tone="brand" />
        <Kpi label="High-priority review flags" value={k?.high_priority ?? 0} tone="urgent" /><Kpi label="Incomplete records" value={k?.incomplete ?? 0} tone="amber" hint="Not recorded ≠ normal" />
        <Kpi label="Need reassessment" value={k?.reassessment_due ?? 0} tone="amber" /><Kpi label="Staff overrides" value={k?.overrides ?? 0} tone="ok" />
      </div>
      {k?.total === 0 ? (
        <div className="card mt-6"><Empty title="The department is empty" hint="Run the 40-patient surge to load simulated patients, or register one manually."><div className="mt-2 flex gap-2"><Link className="btn btn-ghost" to="/register">Register a patient</Link></div></Empty></div>
      ) : (
        <div className="mt-6 grid gap-5 xl:grid-cols-3">
          <Section className="xl:col-span-2" title="Queue preview" right={<Link to="/queue" className="text-xs font-medium text-brand">Open full queue</Link>}>
            <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="text-xs text-navy-300"><tr><th className="py-2 pr-3">#</th><th className="pr-3">Patient</th><th className="pr-3">Complaint</th><th className="pr-3">ML signal</th><th>Review category</th></tr></thead>
              <tbody>{s?.queue_preview.map((p) => (<tr key={p.patient_id} className="border-t border-navy-100"><td className="py-2 pr-3 text-navy-300">{p.queue_position}</td>
                <td className="pr-3"><Link to={`/patients/${p.patient_id}`} className="font-medium text-brand">{p.patient_id}</Link></td><td className="max-w-[220px] truncate pr-3">{p.chief_complaint}</td>
                <td className="pr-3"><SignalBar v={p.ml_signal} band={p.ml_band} /></td><td><CategoryBadge c={p.effective_category} staff={p.override.status === "active"} /></td></tr>))}</tbody></table></div>
          </Section>
          <Section title="Urgency distribution">
            <div className="h-44"><ResponsiveContainer><PieChart><Pie data={Object.entries(s?.distribution ?? {}).map(([name, value]) => ({ name, value }))} dataKey="value" innerRadius={48} outerRadius={72} paddingAngle={2} stroke="none">
              {Object.keys(s?.distribution ?? {}).map((c) => <Cell key={c} fill={CHART_COLORS[c as Category]} />)}</Pie><Tooltip /></PieChart></ResponsiveContainer></div>
            <ul className="mt-2 space-y-1 text-sm">{Object.entries(s?.distribution ?? {}).map(([c, n]) => <li key={c} className="flex items-center justify-between"><span className="flex items-center gap-2"><span className="h-2 w-2 rounded-full" style={{ background: CHART_COLORS[c as Category] }} />{c}</span><b className="tabular-nums">{n}</b></li>)}</ul>
            <p className="mt-3 text-[11px] text-navy-300">Demonstration labels, not validated triage categories.</p>
          </Section>
          <Section title="Latest observation-change alerts">
            {s?.deterioration_alerts.length === 0 ? <p className="py-4 text-sm text-navy-500">No unreviewed changes.</p> : s?.deterioration_alerts.map((p) => (
              <Link to={`/patients/${p.patient_id}`} key={p.patient_id} className="block border-t border-navy-100 py-2 text-sm first:border-0"><b>{p.patient_id}</b> · {p.chief_complaint}<p className="text-xs text-urgent">{p.changes[0]?.text ?? "Suggestion moved up"} · for staff review</p></Link>))}
          </Section>
          <Section title="Recent patient updates"><Feed items={s?.recent_updates ?? []} empty="No updates yet." /></Section>
          <Section title="Reassessment activity"><Feed items={s?.reassessment_activity ?? []} empty="No reassessments yet." /></Section>
          <Section title="Staff activity" className="xl:col-span-3">
            <div className="grid gap-5 md:grid-cols-2"><div className="flex flex-wrap gap-2">{s?.staff_activity.by_staff.map((x) => <span key={x.staff} className="rounded-full bg-navy-50 px-3 py-1 text-xs"><b>{x.staff}</b> · {x.actions} actions</span>)}</div>
              <ul className="space-y-1 text-sm">{s?.staff_activity.recent.slice(0, 5).map((a) => <li key={a.id} className="flex justify-between gap-2"><span className="truncate">{clock(a.created_at)} · {a.staff} · {ACTION_LABEL(a.action)}</span></li>)}</ul></div>
          </Section>
        </div>)}
    </>);
}
