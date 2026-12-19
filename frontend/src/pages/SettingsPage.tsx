import { useState } from "react";
import { Download } from "lucide-react";
import { BASE, api } from "../services/api";
import { usePolling } from "../hooks/usePolling";
import { ErrorBox, PageHeader, Section } from "../components/ui";
import { getStaff, setStaff } from "../utils/format";

export default function SettingsPage() {
  const { data: cfg, error } = usePolling(api.config, [], 60000); const { data: mt } = usePolling(api.metrics, [], 60000); const [name, setName] = useState(getStaff()); const [saved, setSaved] = useState(false);
  return (
    <>
      <PageHeader title="Settings" sub="Staff identity, demonstration policy, ML evaluation and safety notes." />
      <ErrorBox msg={error} />
      <div className="grid gap-5 lg:grid-cols-2">
        <Section title="Staff profile"><label className="label">Name recorded in the audit log</label><div className="flex gap-2"><input className="input" value={name} onChange={(e) => { setName(e.target.value); setSaved(false); }} /><button className="btn btn-primary" onClick={() => { setStaff(name.trim() || "Demo Nurse (simulated)"); setSaved(true); setTimeout(() => location.reload(), 400); }}>Save</button></div>{saved && <p className="mt-2 text-xs text-ok">Saved.</p>}
          <a className="btn btn-ghost mt-4" href={`${BASE}/export/csv`}><Download className="h-4 w-4" />Export simulated data (CSV)</a></Section>
        <Section title="Safety"><ul className="list-disc space-y-1 pl-5 text-sm text-navy-700"><li>Decision-support demonstration. Not a medical device and not approved for clinical use.</li><li>All patients are synthetic. Never enter real patient information.</li><li>Missing readings are shown as Not recorded and are never treated as normal.</li><li>Staff-confirmed priorities are never replaced by ML or Gemini output.</li><li>Categories are software demonstration labels, not validated triage levels.</li></ul></Section>
        <Section title="Demonstration review policy (configurable in backend)" className="lg:col-span-2">
          <div className="overflow-x-auto"><table className="w-full text-sm"><thead className="text-left text-xs text-navy-300"><tr><th className="py-1">Vital</th><th>Critical low</th><th>Watch low</th><th>Watch high</th><th>Critical high</th><th>Significant change</th></tr></thead>
            <tbody>{cfg && Object.entries(cfg.policy.thresholds).map(([k, t]) => { const c = cfg.policy.change_rules[k]; return <tr key={k} className="border-t border-navy-100"><td className="py-2 font-medium">{k.replace(/_/g, " ")}</td><td>{t.crit_low ?? "—"}</td><td>{t.watch_low ?? "—"}</td><td>{t.watch_high ?? "—"}</td><td>{t.crit_high ?? "—"}</td><td>{c ? `${c.direction} ≥ ${c.delta}` : "—"}</td></tr>; })}</tbody></table></div>
          <p className="mt-2 text-xs text-navy-500">{cfg?.policy.disclaimer} Reassessment reminder after {cfg?.reassess_minutes} min for flagged patients.</p></Section>
        <Section title="ML model evaluation" className="lg:col-span-2">
          {mt?.models ? <><div className="overflow-x-auto"><table className="w-full text-sm"><thead className="text-left text-xs text-navy-300"><tr><th className="py-1">Model</th><th>Precision</th><th>Recall</th><th>F1</th><th>ROC-AUC</th><th>Confusion (TN / FP / FN / TP)</th></tr></thead>
            <tbody>{Object.entries(mt.models).map(([n, m]) => <tr key={n} className={`border-t border-navy-100 ${n === mt.selected_model ? "bg-brand-soft font-semibold" : ""}`}><td className="py-2">{n.replace(/_/g, " ")}{n === mt.selected_model && " (selected)"}</td><td>{m.precision}</td><td>{m.recall}</td><td>{m.f1}</td><td>{m.roc_auc}</td><td>{m.confusion_matrix.tn} / {m.confusion_matrix.fp} / {m.confusion_matrix.fn} / {m.confusion_matrix.tp}</td></tr>)}</tbody></table></div>
            <p className="mt-2 text-xs text-navy-500">{mt.dataset.name}: {mt.dataset.rows} rows, {mt.dataset.test_rows} held-out. {mt.caveat}</p></> : <p className="text-sm text-navy-500">Metrics unavailable. Run <code>python -m app.ml.train</code>.</p>}</Section>
        <Section title="Gemini" className="lg:col-span-2"><p className="text-sm">{cfg?.gemini_configured ? `Connected via backend (model ${cfg.gemini_model}).` : "No GEMINI_API_KEY found in backend/.env - explanations use the labelled template fallback."}</p></Section>
      </div>
    </>);
}
