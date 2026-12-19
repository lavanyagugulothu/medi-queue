import type { Category, VitalKey, Vitals } from "../types";

export const VITALS: { key: VitalKey; label: string; short: string; unit: string; step?: string }[] = [
  { key: "heart_rate", label: "Heart rate", short: "HR", unit: "bpm" },
  { key: "systolic_bp", label: "Systolic BP", short: "SBP", unit: "mmHg" },
  { key: "diastolic_bp", label: "Diastolic BP", short: "DBP", unit: "mmHg" },
  { key: "respiratory_rate", label: "Respiratory rate", short: "RR", unit: "/min" },
  { key: "spo2", label: "SpO₂", short: "SpO₂", unit: "%" },
  { key: "temperature", label: "Temperature", short: "Temp", unit: "°C", step: "0.1" },
];
export const emptyVitals = (): Record<VitalKey, string> => ({ heart_rate: "", systolic_bp: "", diastolic_bp: "", respiratory_rate: "", spo2: "", temperature: "" });
export const toVitals = (s: Record<VitalKey, string>): Vitals =>
  Object.fromEntries(VITALS.map(({ key }) => [key, s[key].trim() === "" ? null : Number(s[key])])) as Vitals;

export const CATEGORY_STYLE: Record<Category, { dot: string; chip: string; short: string }> = {
  "Immediate staff review": { dot: "bg-urgent", chip: "bg-urgent-soft text-urgent", short: "Immediate" },
  "Priority staff review": { dot: "bg-amber", chip: "bg-amber-soft text-amber", short: "Priority" },
  "Information incomplete": { dot: "bg-brand", chip: "bg-brand-soft text-brand", short: "Incomplete" },
  "Routine review": { dot: "bg-ok", chip: "bg-ok-soft text-ok", short: "Routine" },
};
export const CHART_COLORS: Record<Category, string> = { "Immediate staff review": "#B5483F", "Priority staff review": "#B97A12", "Information incomplete": "#2F6FDE", "Routine review": "#3E8760" };

export const timeAgo = (iso?: string | null) => {
  if (!iso) return "—";
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return `${Math.floor(s / 86400)} d ago`;
};
export const clock = (iso?: string | null) => (iso ? new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "—");
export const dateTime = (iso?: string | null) => (iso ? new Date(iso).toLocaleString([], { dateStyle: "medium", timeStyle: "short" }) : "—");
export const ACTION_LABEL = (a: string) => a.toLowerCase().replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
export const brief = (o: Record<string, unknown> | null): string => {
  if (!o) return "—";
  return Object.entries(o).map(([k, v]) => `${k.replace(/_/g, " ")}: ${v !== null && typeof v === "object" ? Object.entries(v as object).map(([a, b]) => `${a}=${b ?? "n/r"}`).join(", ") : (v ?? "n/r")}`).join(" · ");
};
export const getStaff = () => localStorage.getItem("technova_staff") || "Demo Nurse (simulated)";
export const setStaff = (s: string) => localStorage.setItem("technova_staff", s);
