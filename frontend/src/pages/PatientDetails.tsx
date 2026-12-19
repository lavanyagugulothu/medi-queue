import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { CheckCircle2, ClipboardList, Pencil, RefreshCw, ShieldCheck, Sparkles, Stethoscope } from "lucide-react";
import { api } from "../services/api";
import { usePolling } from "../hooks/usePolling";
import { CategoryBadge, Empty, ErrorBox, IncompleteBadge, PageHeader, Section, SignalBar, Spinner } from "../components/ui";
import { EditModal, ObservationModal, OverrideModal } from "../components/Modals";
import { VITALS, clock, dateTime, timeAgo } from "../utils/format";
import type { VitalKey } from "../types";

export default function PatientDetails() {
  const { id = "" } = useParams();
  const { data: p, error, reload } = usePolling(() => api.patient(id), [id]);
  const { data: cfg } = usePolling(api.config, [], 60000);
  const [modal, setModal] = useState<"obs" | "ovr" | "edit" | null>(null); const [vital, setVital] = useState<VitalKey>("heart_rate"); const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null);
  if (error && !p) return <ErrorBox msg={error} />;
  if (!p) return <Spinner text="Loading patient…" />;
  const run = async (fn: () => Promise<unknown>) => { setBusy(true); setErr(null); try { await fn(); await reload(); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); } };
  const obs = p.observations; const cur = obs[obs.length - 1]; const prev = obs.length > 1 ? obs[obs.length - 2] : null;
  const changed = new Set(p.changes.map((c) => c.vital)); const ex = p.explanations[0];
  const chart = obs.map((o) => ({ t: clock(o.recorded_at), v: o[vital], sim: o.source !== "intake" }));
  const meta = VITALS.find((x) => x.key === vital)!;
  return (
    <>
      <PageHeader title={`${p.patient_id} · ${p.age ?? "Age n/r"} y · ${p.chief_complaint || "Complaint not recorded"}`} sub={`Simulated patient · arrived ${clock(p.arrival_time)} (${timeAgo(p.arrival_time)}) · registered by ${p.registered_by}`}>
        <button className="btn btn-primary" onClick={() => setModal("obs")}><Stethoscope className="h-4 w-4" />Update observations</button>
        <button className="btn btn-ghost" disabled={busy} onClick={() => run(() => api.explain(p.patient_id))}>{busy ? <Spinner /> : <><Sparkles className="h-4 w-4" />Request new explanation</>}</button>
        <button className="btn btn-ghost" onClick={() => setModal("ovr")}><ShieldCheck className="h-4 w-4" />Override priority</button>
        <Link className="btn btn-ghost" to={`/audit?patient=${p.patient_id}`}><ClipboardList className="h-4 w-4" />View audit history</Link>
      </PageHeader>
      <ErrorBox msg={err} />
      {p.deterioration && <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-urgent-soft px-4 py-3 text-sm text-urgent"><span><b>Observation change flagged for staff attention.</b> {p.changes.map((c) => c.text).join(" · ") || "Automated suggestion moved up."}</span>
        <button className="btn btn-ghost !py-1" onClick={() => run(() => api.review(p.patient_id, "Reviewed"))}><CheckCircle2 className="h-4 w-4" />Mark reviewed</button></div>}
      <div className="grid gap-5 xl:grid-cols-3">
        <div className="space-y-5 xl:col-span-2">
          <Section title="Current observations" right={p.missing.length ? <IncompleteBadge /> : undefined}>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">{VITALS.map((x) => { const val = cur?.[x.key]; const pv = prev?.[x.key]; const fl = p.flags.find((f) => f.vital === x.key);
              return (<div key={x.key} className={`rounded-xl p-3 ${val == null ? "bg-amber-soft" : fl?.level === "critical" ? "bg-urgent-soft" : fl ? "bg-amber-soft" : "bg-navy-50"}`}>
                <p className="text-xs text-navy-500">{x.label}</p>{val == null ? <p className="mt-1 text-sm font-semibold text-amber">Not recorded</p> : <p className="mt-1 text-xl font-semibold tabular-nums">{val}<span className="ml-1 text-xs font-normal text-navy-500">{x.unit}</span></p>}
                {pv != null && val != null && pv !== val && <p className={`text-xs ${changed.has(x.key) ? "font-semibold text-urgent" : "text-navy-500"}`}>was {pv} ({val - pv > 0 ? "+" : ""}{+(val - pv).toFixed(1)})</p>}</div>); })}</div>
            {p.flags.length > 0 && <ul className="mt-3 space-y-1 text-sm">{p.flags.map((f) => <li key={f.text} className={f.level === "critical" ? "text-urgent" : "text-amber"}>• {f.text}</li>)}</ul>}
            <p className="mt-3 text-xs text-navy-500">Latest reading {timeAgo(cur?.recorded_at)} · {p.n_observations} reading(s) on file</p>
          </Section>
          {prev && <Section title="Before and after">
            <table className="w-full text-sm"><thead className="text-left text-xs text-navy-300"><tr><th className="py-1">Observation</th><th>Previous · {clock(prev.recorded_at)}</th><th>Current · {clock(cur.recorded_at)}</th><th>Change</th></tr></thead>
              <tbody>{VITALS.map((x) => { const a = prev[x.key], b = cur[x.key]; return (<tr key={x.key} className={`border-t border-navy-100 ${changed.has(x.key) ? "bg-urgent-soft/60 font-semibold" : ""}`}><td className="py-2">{x.label}</td><td>{a ?? <span className="text-amber">Not recorded</span>}</td><td>{b ?? <span className="text-amber">Not recorded</span>}</td>
                <td>{a != null && b != null ? `${b - a > 0 ? "+" : ""}${+(b - a).toFixed(1)}` : "—"}</td></tr>); })}</tbody></table>
            {cur.source === "simulation" && <p className="mt-2 text-xs font-medium text-amber">SIMULATED change generated by the demonstration button.</p>}
          </Section>}
          <Section title="Observation trend" right={<select className="input !w-auto !py-1" value={vital} onChange={(e) => setVital(e.target.value as VitalKey)} aria-label="Vital">{VITALS.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}</select>}>
            {obs.length < 2 ? <p className="py-6 text-sm text-navy-500">A trend appears after the second set of observations. Use “Update observations”.</p> : (
              <div className="h-52"><ResponsiveContainer><LineChart data={chart} margin={{ left: -16, right: 8, top: 8 }}><CartesianGrid stroke="#E6EBF2" vertical={false} /><XAxis dataKey="t" tick={{ fontSize: 11 }} /><YAxis tick={{ fontSize: 11 }} domain={["auto", "auto"]} unit={" " + meta.unit} width={64} /><Tooltip />
                <Line type="monotone" dataKey="v" name={meta.label} stroke="#2F6FDE" strokeWidth={2} dot={{ r: 4 }} connectNulls={false} /></LineChart></ResponsiveContainer></div>)}
            <p className="mt-1 text-xs text-navy-500">Gaps mean the value was not recorded; they are never drawn as zero.</p>
          </Section>
          <Section title="Gemini explanation" right={ex && <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${ex.source === "gemini" ? "bg-brand-soft text-brand" : "bg-navy-100 text-navy-500"}`}>{ex.source === "gemini" ? `Gemini · ${ex.model}` : "Template fallback"}</span>}>
            {!ex ? <Empty title="No explanation yet" /> : <div className="space-y-3 text-sm">
              <p>{ex.content.patient_summary}</p>
              <div><p className="text-xs font-semibold text-navy-500">Concerning observations</p><ul className="list-disc pl-5">{ex.content.concerning_observations.map((x) => <li key={x}>{x}</li>)}</ul></div>
              <div><p className="text-xs font-semibold text-navy-500">Missing information</p><ul className="list-disc pl-5 text-amber">{ex.content.missing_information.map((x) => <li key={x}>{x}</li>)}</ul></div>
              <div><p className="text-xs font-semibold text-navy-500">Reason for staff review</p><p>{ex.content.reason_for_staff_review}</p></div>
              <div><p className="text-xs font-semibold text-navy-500">Suggested reassessment attention</p><p>{ex.content.suggested_reassessment_attention}</p></div>
              <p className="rounded-lg bg-navy-50 p-2 text-xs text-navy-500">{ex.content.safety_disclaimer}</p>
              <p className="text-xs text-navy-300">Generated {dateTime(ex.created_at)} ({ex.trigger}){ex.error && ` · ${ex.error}`}</p></div>}
          </Section>
        </div>
        <div className="space-y-5">
          <Section title="Review priority">
            <div className="space-y-3 text-sm">
              <div><p className="text-xs text-navy-500">Automated demonstration suggestion</p><div className="mt-1"><CategoryBadge c={p.suggested_category} /></div></div>
              <div><p className="text-xs text-navy-500">Staff-confirmed priority</p>{p.override.status === "active" ? <div className="mt-1 space-y-1"><CategoryBadge c={p.override.category!} staff /><p className="text-xs">“{p.override.reason}”</p><p className="text-xs text-navy-500">{p.override.by} · {dateTime(p.override.at)}</p><p className="text-xs text-navy-500">Suggestion when set: {p.override.automated_suggestion_at_override}</p></div> : <p className="mt-1 text-navy-500">None. The automated suggestion applies.</p>}</div>
              <div><p className="text-xs text-navy-500">Queue position now</p><b>Effective: {p.effective_category}</b></div>
              <div><p className="text-xs text-navy-500">Staff review status</p><select className="input mt-1" value={p.review_status} onChange={(e) => run(() => api.review(p.patient_id, e.target.value))}><option>Pending</option><option>In review</option><option>Reviewed</option></select></div>
            </div></Section>
          <Section title="ML observation signal (experimental)">
            <SignalBar v={p.ml_signal} band={p.ml_band} />
            <p className="mt-2 text-sm">Band: <b>{p.ml_band}</b></p>
            {p.ml_drivers.length > 0 && <ul className="mt-2 list-disc pl-5 text-sm">{p.ml_drivers.map((d) => <li key={d}>{d}</li>)}</ul>}
            <p className="mt-3 text-xs text-navy-500">{p.ml_explain}</p>
            {p.reasons.length > 0 && <div className="mt-3 border-t border-navy-100 pt-3"><p className="text-xs font-semibold text-navy-500">Why this suggestion</p><ul className="mt-1 list-disc pl-5 text-sm">{p.reasons.map((r) => <li key={r}>{r}</li>)}</ul></div>}
          </Section>
          <Section title="Patient details" right={<button className="btn btn-ghost !py-1" onClick={() => setModal("edit")}><Pencil className="h-3.5 w-3.5" />Edit</button>}>
            <dl className="space-y-2 text-sm">{([["Symptoms", p.symptoms], ["Medical history", p.medical_history], ["Existing conditions", p.existing_conditions], ["Allergies", p.allergies], ["Notes", p.notes]] as const).map(([k, val]) => <div key={k}><dt className="text-xs text-navy-500">{k}</dt><dd>{val || <span className="text-amber">Not recorded</span>}</dd></div>)}</dl></Section>
          <Section title="Reassessment and override history">
            <ul className="space-y-2 text-sm">{obs.slice(1).reverse().map((o) => <li key={o.id}><b>{clock(o.recorded_at)}</b> · {o.source === "simulation" ? "SIMULATED " : ""}reassessment by {o.recorded_by}</li>)}
              {p.overrides.map((o) => <li key={o.id}><b>{clock(o.created_at)}</b> · Override {o.action === "set" ? `set to ${o.new_category}` : "cleared"} by {o.staff}<p className="text-xs text-navy-500">{o.reason}</p></li>)}
              {obs.length < 2 && p.overrides.length === 0 && <li className="text-navy-500">No reassessments or overrides yet.</li>}</ul></Section>
          <button className="btn btn-ghost w-full" onClick={() => reload()}><RefreshCw className="h-4 w-4" />Refresh</button>
        </div>
      </div>
      {modal === "obs" && <ObservationModal p={p} open onClose={() => setModal(null)} onDone={reload} />}
      {modal === "ovr" && <OverrideModal p={p} cats={cfg?.categories ?? ["Immediate staff review", "Priority staff review", "Information incomplete", "Routine review"]} open onClose={() => setModal(null)} onDone={reload} />}
      {modal === "edit" && <EditModal p={p} open onClose={() => setModal(null)} onDone={reload} />}
    </>);
}
