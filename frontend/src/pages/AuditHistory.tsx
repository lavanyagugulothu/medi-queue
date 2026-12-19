import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { api } from "../services/api";
import { usePolling } from "../hooks/usePolling";
import { Empty, ErrorBox, PageHeader } from "../components/ui";
import { ACTION_LABEL, brief, dateTime } from "../utils/format";

export default function AuditHistory() {
  const [sp] = useSearchParams();
  const [patient, setPatient] = useState(sp.get("patient") ?? ""); const [action, setAction] = useState(""); const [staff, setStaff] = useState(""); const [date, setDate] = useState("");
  const { data, error } = usePolling(() => api.audit({ patient_id: patient.trim(), action, staff, date }), [patient, action, staff, date], 4000);
  return (
    <>
      <PageHeader title="Audit history" sub="Every registration, observation update, ML change, explanation and override, stored in the database." />
      <div className="card mb-5 grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
        <div><label className="label">Patient ID</label><input className="input" value={patient} onChange={(e) => setPatient(e.target.value)} placeholder="e.g. P014" /></div>
        <div><label className="label">Action type</label><select className="input" value={action} onChange={(e) => setAction(e.target.value)}><option value="">All</option>{data?.actions.map((a) => <option key={a} value={a}>{ACTION_LABEL(a)}</option>)}</select></div>
        <div><label className="label">Staff member</label><select className="input" value={staff} onChange={(e) => setStaff(e.target.value)}><option value="">All</option>{data?.staff.map((s) => <option key={s}>{s}</option>)}</select></div>
        <div><label className="label">Date</label><input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></div>
      </div>
      <ErrorBox msg={error} />
      {data && data.items.length === 0 ? <div className="card"><Empty title="No audit entries match" /></div> : (
        <ol className="relative ml-3 space-y-4 border-l border-navy-100 pl-6">{data?.items.map((a) => (
          <li key={a.id} className="relative"><span className={`absolute -left-[31px] top-1.5 h-2.5 w-2.5 rounded-full ring-4 ring-navy-50 ${a.action.startsWith("OVERRIDE") ? "bg-ok" : a.action.includes("DETERIORATION") ? "bg-urgent" : a.action.startsWith("EXPLANATION") ? "bg-brand" : "bg-navy-300"}`} />
            <div className="card p-4 text-sm"><div className="flex flex-wrap items-center justify-between gap-2"><p className="font-semibold">{ACTION_LABEL(a.action)}{a.patient_id && <span className="ml-2 rounded bg-navy-50 px-1.5 py-0.5 text-xs">{a.patient_id}</span>}</p><span className="text-xs text-navy-300">{dateTime(a.created_at)} · {a.staff}</span></div>
              {a.detail && <p className="mt-1 text-navy-500">{a.detail}</p>}
              {(a.previous || a.updated) && <div className="mt-2 grid gap-2 text-xs md:grid-cols-2"><p className="rounded-lg bg-navy-50 p-2"><b>Previous</b><br />{brief(a.previous)}</p><p className="rounded-lg bg-brand-soft p-2"><b>Updated</b><br />{brief(a.updated)}</p></div>}</div></li>))}</ol>)}
    </>);
}
