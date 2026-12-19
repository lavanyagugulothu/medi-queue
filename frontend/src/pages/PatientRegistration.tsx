import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../services/api";
import { ErrorBox, IncompleteBadge, PageHeader, Section, Spinner } from "../components/ui";
import { VITALS, emptyVitals, getStaff, toVitals } from "../utils/format";

export default function PatientRegistration() {
  const nav = useNavigate();
  const [f, setF] = useState({ patient_id: "", age: "", chief_complaint: "", symptoms: "", medical_history: "", existing_conditions: "", allergies: "", notes: "", arrival_time: new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) });
  const [v, setV] = useState(emptyVitals()); const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null);
  const missing = VITALS.filter((x) => v[x.key].trim() === "");
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setErr(null);
    try {
      const p = await api.register({ patient_id: f.patient_id.trim() || null, age: f.age === "" ? null : Number(f.age), chief_complaint: f.chief_complaint, symptoms: f.symptoms, medical_history: f.medical_history, existing_conditions: f.existing_conditions,
        allergies: f.allergies, notes: f.notes, arrival_time: f.arrival_time ? new Date(f.arrival_time).toISOString().slice(0, 19) : null, vitals: toVitals(v) });
      nav(`/patients/${p.patient_id}`);
    } catch (e2) { setErr((e2 as Error).message); setBusy(false); }
  };
  const txt = (k: keyof typeof f, label: string, ph = "") => <div><label className="label">{label}</label><input className="input" value={f[k]} onChange={set(k)} placeholder={ph || "Not recorded"} /></div>;
  return (
    <form onSubmit={submit}>
      <PageHeader title="Register patient" sub="Partial registration is allowed. Anything left blank is saved as Not recorded - never zero and never normal."><span className="rounded-full bg-amber-soft px-3 py-1 text-xs font-medium text-amber">Demonstration mode · enter simulated data only</span></PageHeader>
      <div className="grid gap-5 lg:grid-cols-2">
        <Section title="Patient information">
          <div className="grid gap-3 sm:grid-cols-2">
            <div><label className="label">Patient ID</label><input className="input" value={f.patient_id} onChange={set("patient_id")} placeholder="Auto-generated (or enter a unique ID)" /></div>
            <div><label className="label">Age</label><input className="input" type="number" min={0} max={120} value={f.age} onChange={set("age")} placeholder="Not recorded" /></div>
            <div className="sm:col-span-2">{txt("chief_complaint", "Chief complaint")}</div><div className="sm:col-span-2">{txt("symptoms", "Symptoms")}</div>
            {txt("medical_history", "Medical history")}{txt("existing_conditions", "Existing conditions")}{txt("allergies", "Allergies (if available)")}
            <div><label className="label">Arrival time</label><input className="input" type="datetime-local" value={f.arrival_time} onChange={set("arrival_time")} /></div>
            <div className="sm:col-span-2">{txt("notes", "Additional notes")}</div>
            <div><label className="label">Registering staff</label><input className="input bg-navy-50" readOnly value={getStaff()} /></div>
          </div>
        </Section>
        <Section title="Vital signs" right={missing.length > 0 ? <IncompleteBadge /> : <span className="text-xs text-ok">All six recorded</span>}>
          <div className="grid gap-3 sm:grid-cols-2">{VITALS.map((x) => (
            <div key={x.key}><label className="label">{x.label} ({x.unit})</label><input className="input" type="number" step={x.step ?? "1"} inputMode="decimal" value={v[x.key]} onChange={(e) => setV({ ...v, [x.key]: e.target.value })} placeholder="Not recorded" />
              {v[x.key].trim() === "" && <p className="mt-1 text-[11px] font-medium text-amber">{x.label}: Not recorded</p>}</div>))}</div>
          <p className="mt-4 text-xs text-navy-500">Valid ranges are enforced by the server (e.g. SpO₂ 50–100, temperature 30–45 °C). {missing.length > 0 && `${missing.length} of 6 vital signs will be flagged as missing and shown to staff.`}</p>
        </Section>
      </div>
      <div className="mt-5 space-y-3"><ErrorBox msg={err} /><div className="flex justify-end"><button className="btn btn-primary" disabled={busy}>{busy ? <Spinner text="Registering and generating explanation…" /> : "Register patient"}</button></div></div>
    </form>);
}
