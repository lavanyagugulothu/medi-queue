import { useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../services/api";
import { usePolling } from "../hooks/usePolling";
import { CategoryBadge, Empty, ErrorBox, PageHeader, Section } from "../components/ui";
import { timeAgo } from "../utils/format";

export default function AIExplanations() {
  const { data, error } = usePolling(api.explanations, [], 5000); const { data: cfg } = usePolling(api.config, [], 60000); const [src, setSrc] = useState("");
  const rows = (data ?? []).filter((r) => !src || r.explanation.source === src);
  return (
    <>
      <PageHeader title="AI explanations" sub="Latest explanation per patient. Gemini describes the supplied facts; it never diagnoses, treats or scores."><select className="input !w-auto" value={src} onChange={(e) => setSrc(e.target.value)} aria-label="Source"><option value="">All sources</option><option value="gemini">Gemini</option><option value="fallback">Template fallback</option></select></PageHeader>
      <ErrorBox msg={error} />
      <Section title="How the Gemini integration works" className="mb-5">
        <div className="grid gap-4 text-sm md:grid-cols-2">
          <div><p className="font-semibold">Where it is called</p><p className="text-navy-500">Backend only: <code>services/gemini_service.py</code>, on registration, reassessment, manual request and for the top of a surge queue. The API key never reaches the browser.</p></div>
          <div><p className="font-semibold">What is sent</p><p className="text-navy-500">Only recorded facts: age, complaint, symptoms, vitals (“Not recorded” stays unknown), rule flags, changes, missing items and the experimental ML signal.</p></div>
          <div><p className="font-semibold">Validation</p><p className="text-navy-500">JSON schema enforced (Pydantic), diagnosis/treatment wording rejected, and the safety disclaimer is fixed server-side.</p></div>
          <div><p className="font-semibold">Failures</p><p className="text-navy-500">Missing key, timeout, quota or invalid output falls back to a deterministic template and the reason is stored and shown.</p></div>
          <div className="md:col-span-2"><p className="font-semibold">Why Gemini cannot decide</p><p className="text-navy-500">Queue order comes from a configurable rule policy plus an experimental ML signal. Gemini only words an explanation, and staff overrides always win. Status: {cfg ? (cfg.gemini_configured ? `Gemini key configured (${cfg.gemini_model})` : "No GEMINI_API_KEY set - template fallback in use") : "…"}</p></div>
        </div></Section>
      {rows.length === 0 ? <div className="card"><Empty title="No explanations yet" hint="Register a patient or run the surge." /></div> : (
        <div className="grid gap-4 lg:grid-cols-2">{rows.map((r) => (
          <div key={r.patient_id} className="card p-5 text-sm"><div className="mb-2 flex flex-wrap items-center justify-between gap-2"><Link to={`/patients/${r.patient_id}`} className="font-semibold text-brand">#{r.queue_position} · {r.patient_id}</Link><CategoryBadge c={r.effective_category} /></div>
            <p>{r.explanation.content.patient_summary}</p><p className="mt-2 text-navy-500">{r.explanation.content.reason_for_staff_review}</p>
            <p className="mt-3 flex items-center gap-2 text-xs text-navy-300"><span className={`rounded-full px-2 py-0.5 font-semibold ${r.explanation.source === "gemini" ? "bg-brand-soft text-brand" : "bg-navy-100 text-navy-500"}`}>{r.explanation.source === "gemini" ? "Gemini" : "Template"}</span>{timeAgo(r.explanation.created_at)}</p></div>))}</div>)}
    </>);
}
