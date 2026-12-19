import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Flame, RotateCcw, TrendingDown } from "lucide-react";
import { api } from "../services/api";
import { ErrorBox, Spinner } from "./ui";

export default function DemoControls({ onDone }: { onDone: () => void }) {
  const [busy, setBusy] = useState<string | null>(null); const [err, setErr] = useState<string | null>(null); const [fixed, setFixed] = useState(false); const nav = useNavigate();
  const run = async (k: string, fn: () => Promise<unknown>, after?: () => void) => {
    setBusy(k); setErr(null);
    try { await fn(); onDone(); after?.(); } catch (e) { setErr((e as Error).message); } finally { setBusy(null); }
  };
  return (
    <div className="flex flex-col items-end gap-2">
      <div className="flex flex-wrap justify-end gap-2">
        <button className="btn btn-brand" disabled={!!busy} onClick={() => run("surge", () => api.surge(fixed ? 2026 : undefined))}>{busy === "surge" ? <Spinner text="Generating…" /> : <><Flame className="h-4 w-4" />SIMULATE 40 PATIENT SURGE</>}</button>
        <button className="btn btn-primary" disabled={!!busy} onClick={() => run("det", () => api.deteriorate(), () => nav("/patients/P014"))}>{busy === "det" ? <Spinner text="Reassessing…" /> : <><TrendingDown className="h-4 w-4" />SIMULATE PATIENT DETERIORATION</>}</button>
        <button className="btn btn-ghost" disabled={!!busy} onClick={() => { if (window.confirm("Reset all demonstration data, including audit history?")) run("reset", api.reset); }}><RotateCcw className="h-4 w-4" />Reset demonstration</button>
      </div>
      <label className="flex items-center gap-2 text-xs text-navy-500"><input type="checkbox" checked={fixed} onChange={(e) => setFixed(e.target.checked)} />Reproducible seed (2026)</label>
      <ErrorBox msg={err} />
    </div>);
}
