import { useState } from "react";
import type { Category, PatientDetail } from "../types";
import { api } from "../services/api";
import { VITALS, emptyVitals, toVitals } from "../utils/format";
import { ErrorBox, Modal, Spinner, CategoryBadge } from "./ui";

export function ObservationModal({ p, open, onClose, onDone }: { p: PatientDetail; open: boolean; onClose: () => void; onDone: () => void }) {
  const [v, setV] = useState(emptyVitals()); const [note, setNote] = useState(""); const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null);
  const prev = p.observations[p.observations.length - 1];
  const submit = async () => {
    setBusy(true); setErr(null);
    try { await api.reassess(p.patient_id, toVitals(v), note); setV(emptyVitals()); setNote(""); onDone(); onClose(); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <Modal open={open} onClose={onClose} title={`Update observations · ${p.patient_id}`}>
      <p className="mb-3 text-sm text-navy-500">Enter only what was measured. Blank fields are saved as <b>Not recorded</b>, never as normal. Grey hints show the previous reading.</p>
      <div className="grid grid-cols-2 gap-3">{VITALS.map((x) => (
        <div key={x.key}><label className="label">{x.label} ({x.unit})</label>
          <input className="input" type="number" step={x.step ?? "1"} inputMode="decimal" value={v[x.key]} placeholder={prev?.[x.key] != null ? `prev ${prev[x.key]}` : "Not recorded"} onChange={(e) => setV({ ...v, [x.key]: e.target.value })} /></div>))}</div>
      <label className="label mt-3">Note (optional)</label><input className="input" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
      <div className="mt-3"><ErrorBox msg={err} /></div>
      <div className="mt-5 flex justify-end gap-2"><button className="btn btn-ghost" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" disabled={busy} onClick={submit}>{busy ? <Spinner text="Reassessing + explaining…" /> : "Save and reassess"}</button></div>
    </Modal>);
}

export function OverrideModal({ p, cats, open, onClose, onDone }: { p: PatientDetail; cats: Category[]; open: boolean; onClose: () => void; onDone: () => void }) {
  const [cat, setCat] = useState<Category>(p.override.category ?? p.suggested_category); const [reason, setReason] = useState(""); const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null);
  const go = async (clear: boolean) => {
    setBusy(true); setErr(null);
    try { await api.override(p.patient_id, clear ? null : cat, reason); setReason(""); onDone(); onClose(); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <Modal open={open} onClose={onClose} title={`Override priority · ${p.patient_id}`}>
      <div className="mb-3 flex flex-wrap items-center gap-2 text-sm"><span className="text-navy-500">Automated suggestion:</span><CategoryBadge c={p.suggested_category} /></div>
      {p.override.status === "active" && <div className="mb-3 flex flex-wrap items-center gap-2 text-sm"><span className="text-navy-500">Current staff priority:</span><CategoryBadge c={p.override.category!} staff /></div>}
      <label className="label">Staff-selected category</label>
      <select className="input" value={cat} onChange={(e) => setCat(e.target.value as Category)}>{cats.map((c) => <option key={c}>{c}</option>)}</select>
      <label className="label mt-3">Reason (required)</label>
      <textarea className="input min-h-[84px]" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Bedside assessment differs from automated suggestion" maxLength={1000} />
      <p className="mt-2 text-xs text-navy-500">Your selection stays in force until staff change or clear it. New ML signals and AI explanations never replace it.</p>
      <div className="mt-3"><ErrorBox msg={err} /></div>
      <div className="mt-5 flex flex-wrap justify-end gap-2"><button className="btn btn-ghost" onClick={onClose}>Cancel</button>
        {p.override.status === "active" && <button className="btn btn-ghost" disabled={busy || reason.length < 5} onClick={() => go(true)}>Clear override</button>}
        <button className="btn btn-primary" disabled={busy || reason.trim().length < 5} onClick={() => go(false)}>{busy ? <Spinner /> : "Confirm override"}</button></div>
    </Modal>);
}

export function EditModal({ p, open, onClose, onDone }: { p: PatientDetail; open: boolean; onClose: () => void; onDone: () => void }) {
  const [f, setF] = useState({ age: p.age?.toString() ?? "", chief_complaint: p.chief_complaint, symptoms: p.symptoms, medical_history: p.medical_history, existing_conditions: p.existing_conditions, allergies: p.allergies, notes: p.notes });
  const [err, setErr] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const save = async () => { try { await api.update(p.patient_id, { ...f, age: f.age === "" ? null : Number(f.age) }); onDone(); onClose(); } catch (e) { setErr((e as Error).message); } };
  return (
    <Modal open={open} onClose={onClose} title={`Edit details · ${p.patient_id}`}>
      <div className="space-y-3">
        <div><label className="label">Age</label><input className="input" type="number" value={f.age} onChange={set("age")} /></div>
        {(["chief_complaint", "symptoms", "medical_history", "existing_conditions", "allergies", "notes"] as const).map((k) => (
          <div key={k}><label className="label">{k.replace(/_/g, " ")}</label><input className="input" value={f[k]} onChange={set(k)} /></div>))}
      </div>
      <div className="mt-3"><ErrorBox msg={err} /></div>
      <div className="mt-5 flex justify-end gap-2"><button className="btn btn-ghost" onClick={onClose}>Cancel</button><button className="btn btn-primary" onClick={save}>Save changes</button></div>
    </Modal>);
}
