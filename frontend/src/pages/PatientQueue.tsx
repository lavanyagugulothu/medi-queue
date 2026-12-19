import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { Search } from "lucide-react";
import { api } from "../services/api";
import { usePolling } from "../hooks/usePolling";
import { CategoryBadge, Empty, ErrorBox, IncompleteBadge, PageHeader, SignalBar, VitalChips } from "../components/ui";
import DemoControls from "../components/DemoControls";
import { clock, timeAgo } from "../utils/format";

export default function PatientQueue() {
  const [q, setQ] = useState(""); const [status, setStatus] = useState(""); const [cat, setCat] = useState(""); const [sort, setSort] = useState("queue"); const nav = useNavigate();
  const { data, error, reload } = usePolling(() => api.patients({ q, review_status: status, category: cat, sort }), [q, status, cat, sort]);
  return (
    <>
      <PageHeader title="Patient queue" sub="Ordered for staff review. Staff-confirmed priorities always take precedence over automated suggestions."><DemoControls onDone={reload} /></PageHeader>
      <div className="card mb-4 flex flex-wrap items-center gap-3 p-3">
        <div className="relative min-w-[200px] flex-1"><Search className="absolute left-3 top-2.5 h-4 w-4 text-navy-300" /><input className="input !pl-9" placeholder="Search by patient ID or complaint" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search" /></div>
        <select className="input !w-auto" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Review status"><option value="">All review statuses</option><option>Pending</option><option>In review</option><option>Reviewed</option></select>
        <select className="input !w-auto" value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Priority"><option value="">All demonstration priorities</option><option>Immediate staff review</option><option>Priority staff review</option><option>Information incomplete</option><option>Routine review</option></select>
        <select className="input !w-auto" value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort"><option value="queue">Sort: queue order</option><option value="arrival">Arrival (oldest first)</option><option value="ml">ML signal (high first)</option><option value="age">Age</option><option value="id">Patient ID</option></select>
        <span className="text-xs text-navy-500">{data?.length ?? 0} shown</span>
      </div>
      <ErrorBox msg={error} />
      <div className="card overflow-x-auto">
        {data && data.length === 0 ? <Empty title="No patients match" hint="Clear the filters, or run SIMULATE 40 PATIENT SURGE." /> : (
          <table className="w-full min-w-[1000px] text-left text-sm"><thead className="border-b border-navy-100 text-xs text-navy-300"><tr>
            {["#", "Patient", "Age", "Chief complaint", "Arrival", "Available vitals", "ML signal", "Suggested review category", "Missing information", "Last reassessment", "Status"].map((h) => <th key={h} className="px-3 py-3 font-medium">{h}</th>)}</tr></thead>
            <tbody>{data?.map((p) => (
              <motion.tr layout="position" key={p.patient_id} onClick={() => nav(`/patients/${p.patient_id}`)} animate={{ backgroundColor: p.recently_changed ? "#EAF1FD" : "#FFFFFF" }} transition={{ duration: 0.8 }}
                className="cursor-pointer border-b border-navy-100 last:border-0 hover:!bg-navy-50 align-top">
                <td className="px-3 py-3 tabular-nums text-navy-300">{p.queue_position}</td>
                <td className="px-3 py-3 font-semibold">{p.patient_id}{p.new_obs && <span title="New observations since last review" className="ml-2 inline-block h-2 w-2 animate-pulse rounded-full bg-brand" />}{p.deterioration && <div className="text-[11px] font-medium text-urgent">Changed · review</div>}</td>
                <td className="px-3 py-3">{p.age ?? <span className="text-amber">n/r</span>}</td><td className="max-w-[200px] px-3 py-3">{p.chief_complaint || <span className="text-amber">Not recorded</span>}</td>
                <td className="px-3 py-3 text-navy-500">{clock(p.arrival_time)}</td><td className="px-3 py-3"><VitalChips v={p.vitals} /></td>
                <td className="px-3 py-3"><SignalBar v={p.ml_signal} band={p.ml_band} /></td>
                <td className="px-3 py-3"><CategoryBadge c={p.effective_category} staff={p.override.status === "active"} />{p.override.status === "active" && <div className="mt-1 text-[11px] text-navy-500">Automated: {p.suggested_category}</div>}</td>
                <td className="px-3 py-3">{p.missing.length ? <><IncompleteBadge /><div className="mt-1 text-[11px] text-navy-500">{p.missing.join(", ")}</div></> : <span className="text-xs text-navy-300">—</span>}</td>
                <td className="px-3 py-3 text-navy-500">{p.last_reassessed_at ? timeAgo(p.last_reassessed_at) : "Intake only"}{p.reassessment_due && <div className="text-[11px] text-amber">Reassessment due</div>}</td>
                <td className="px-3 py-3 text-navy-500">{p.review_status}</td></motion.tr>))}</tbody></table>)}
      </div>
    </>);
}
