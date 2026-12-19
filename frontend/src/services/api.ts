import type { AppConfig, AuditItem, Explanation, Metrics, Monitoring, Patient, PatientDetail, Stats, Vitals } from "../types";
import { getStaff } from "../utils/format";

export const BASE: string = import.meta.env.VITE_API_URL ?? "http://localhost:8000";

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  let r: Response;
  try { r = await fetch(BASE + path, { headers: { "Content-Type": "application/json" }, ...init }); }
  catch { throw new Error("Cannot reach the TECHNOVA backend. Is it running on " + BASE + "?"); }
  if (!r.ok) {
    let msg = r.statusText;
    try { const j = await r.json(); msg = typeof j.detail === "string" ? j.detail : j.detail?.map((d: { loc: string[]; msg: string }) => `${d.loc.slice(1).join(".")}: ${d.msg}`).join("; ") ?? msg; } catch { /* ignore */ }
    throw new Error(msg);
  }
  return r.json() as Promise<T>;
}
const post = <T,>(p: string, body: unknown) => req<T>(p, { method: "POST", body: JSON.stringify(body) });
const staff = () => ({ staff: getStaff() });

export const api = {
  stats: () => req<Stats>("/dashboard/stats"),
  monitoring: () => req<Monitoring>("/monitoring"),
  config: () => req<AppConfig>("/config"),
  metrics: () => req<Metrics>("/ml/metrics"),
  patients: (p: { q?: string; review_status?: string; category?: string; sort?: string }) => req<Patient[]>("/patients?" + new URLSearchParams(Object.entries(p).filter(([, v]) => v) as [string, string][])),
  patient: (id: string) => req<PatientDetail>(`/patients/${id}`),
  register: (body: unknown) => post<PatientDetail>("/patients", { ...(body as object), registered_by: getStaff() }),
  update: (id: string, body: unknown) => req<PatientDetail>(`/patients/${id}`, { method: "PUT", body: JSON.stringify({ ...(body as object), ...staff() }) }),
  reassess: (id: string, vitals: Vitals, note: string) => post<{ patient: PatientDetail }>(`/patients/${id}/reassess`, { vitals, note, ...staff() }),
  explain: (id: string) => post<Explanation>(`/patients/${id}/explain`, staff()),
  override: (id: string, category: string | null, reason: string) => post<PatientDetail>(`/patients/${id}/override`, { category, reason, ...staff() }),
  review: (id: string, status: string) => post<PatientDetail>(`/patients/${id}/review`, { status, ...staff() }),
  audit: (p: Record<string, string>) => req<{ items: AuditItem[]; actions: string[]; staff: string[] }>("/audit?" + new URLSearchParams(Object.entries(p).filter(([, v]) => v))),
  explanations: () => req<{ patient_id: string; chief_complaint: string; effective_category: Patient["effective_category"]; queue_position: number; explanation: Explanation }[]>("/explanations"),
  surge: (seed?: number) => post<{ seed: number; created: number }>("/simulation/surge", { seed: seed ?? null, ...staff() }),
  deteriorate: () => post<{ patient_id: string }>("/simulation/deterioration", staff()),
  reset: () => post<{ status: string }>("/simulation/reset", staff()),
};
