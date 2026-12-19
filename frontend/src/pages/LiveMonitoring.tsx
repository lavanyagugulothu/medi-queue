import { Link } from "react-router-dom";
import { api } from "../services/api";
import { usePolling } from "../hooks/usePolling";
import { CategoryBadge, ErrorBox, Kpi, PageHeader, Section } from "../components/ui";
import { ACTION_LABEL, timeAgo } from "../utils/format";
import type { Patient } from "../types";

const Row = ({ p, extra }: { p: Patient; extra?: string }) => (
  <Link to={`/patients/${p.patient_id}`} className={`flex items-center justify-between gap-2 rounded-xl px-2 py-2 text-sm transition-colors hover:bg-navy-50 ${p.recently_changed ? "bg-brand-soft" : ""}`}>
    <span className="min-w-0"><b>{p.patient_id}</b> <span className="text-navy-500">{p.chief_complaint}</span>{extra && <span className="block truncate text-xs text-navy-500">{extra}</span>}</span><CategoryBadge c={p.effective_category} staff={p.override.status === "active"} /></Link>);
const List = ({ rows, empty, extra }: { rows: Patient[]; empty: string; extra?: (p: Patient) => string }) => rows.length === 0 ? <p className="py-3 text-sm text-navy-500">{empty}</p> : <div className="space-y-0.5">{rows.map((p) => <Row key={p.patient_id} p={p} extra={extra?.(p)} />)}</div>;

export default function LiveMonitoring() {
  const { data: m, error } = usePolling(api.monitoring, [], 2500);
  return (
    <>
      <PageHeader title="Live monitoring" sub="Refreshes every few seconds from the backend. Items are prompts for qualified staff, not instructions to treat."><span className="flex items-center gap-2 rounded-full bg-ok-soft px-3 py-1 text-xs font-medium text-ok"><span className="h-2 w-2 animate-pulse rounded-full bg-ok" />Polling live</span></PageHeader>
      <ErrorBox msg={error} />
      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4"><Kpi label="Pending review items" value={m?.pending_count ?? 0} tone="brand" /><Kpi label="Need staff review" value={m?.needs_review.length ?? 0} tone="urgent" /><Kpi label="New observation changes" value={m?.concerning_changes.length ?? 0} tone="amber" /><Kpi label="Incomplete records" value={m?.incomplete.length ?? 0} tone="amber" /></div>
      <div className="grid gap-5 lg:grid-cols-2">
        <Section title="Recently reassessed"><List rows={m?.recently_reassessed ?? []} empty="No reassessments yet." extra={(p) => `Reassessed ${timeAgo(p.last_reassessed_at)}`} /></Section>
        <Section title="New concerning observation changes"><List rows={m?.concerning_changes ?? []} empty="No significant changes." extra={(p) => p.changes.map((c) => c.text).join(" · ")} /></Section>
        <Section title="Patients requiring staff review"><List rows={m?.needs_review ?? []} empty="Nothing pending." extra={(p) => p.reasons[0]} /></Section>
        <Section title="Incomplete patient records"><List rows={m?.incomplete ?? []} empty="All records complete." extra={(p) => `Not recorded: ${p.missing.join(", ")}`} /></Section>
        <Section title="Activity feed" className="lg:col-span-2"><ul className="divide-y divide-navy-100">{m?.feed.map((a) => <li key={a.id} className="flex justify-between gap-3 py-2 text-sm"><span>{a.patient_id && <b>{a.patient_id} </b>}{ACTION_LABEL(a.action)} <span className="text-navy-500">· {a.detail}</span></span><span className="shrink-0 text-xs text-navy-300">{timeAgo(a.created_at)}</span></li>)}</ul></Section>
      </div>
    </>);
}
