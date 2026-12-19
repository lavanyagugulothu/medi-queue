import { type ReactNode } from "react";
import { AlertTriangle, Loader2 } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import type { Category, Vitals } from "../types";
import { CATEGORY_STYLE, VITALS } from "../utils/format";

export const CategoryBadge = ({ c, staff }: { c: Category; staff?: boolean }) => (
  <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${CATEGORY_STYLE[c].chip}`}>
    <span className={`h-1.5 w-1.5 rounded-full ${CATEGORY_STYLE[c].dot}`} />{c}{staff && <span className="ml-1 rounded bg-white/70 px-1 text-[10px]">Staff</span>}
  </span>
);
export const IncompleteBadge = () => <span className="inline-block rounded-md bg-amber-soft px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-amber">INCOMPLETE INFORMATION</span>;
export const Spinner = ({ text }: { text?: string }) => <span className="inline-flex items-center gap-2 text-sm text-navy-500"><Loader2 className="h-4 w-4 animate-spin" />{text}</span>;
export const ErrorBox = ({ msg }: { msg: string | null }) => msg ? <div role="alert" className="flex items-start gap-2 rounded-xl bg-urgent-soft px-3 py-2 text-sm text-urgent"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />{msg}</div> : null;
export const Empty = ({ title, hint, children }: { title: string; hint?: string; children?: ReactNode }) => (
  <div className="flex flex-col items-center gap-2 px-6 py-12 text-center"><p className="font-semibold">{title}</p>{hint && <p className="max-w-sm text-sm text-navy-500">{hint}</p>}{children}</div>
);
export const PageHeader = ({ title, sub, children }: { title: string; sub?: string; children?: ReactNode }) => (
  <div className="mb-6 flex flex-wrap items-end justify-between gap-3"><div><h1 className="text-2xl font-semibold tracking-tight">{title}</h1>{sub && <p className="mt-1 text-sm text-navy-500">{sub}</p>}</div><div className="flex flex-wrap gap-2">{children}</div></div>
);
export const Section = ({ title, right, children, className = "" }: { title: string; right?: ReactNode; children: ReactNode; className?: string }) => (
  <section className={`card p-5 ${className}`}><div className="mb-3 flex items-center justify-between gap-2"><h2 className="text-sm font-semibold">{title}</h2>{right}</div>{children}</section>
);
const TONE = { navy: "text-navy", urgent: "text-urgent", amber: "text-amber", brand: "text-brand", ok: "text-ok" };
export const Kpi = ({ label, value, tone = "navy", hint }: { label: string; value: number | string; tone?: "navy" | "urgent" | "amber" | "brand" | "ok"; hint?: string }) => (
  <div className="card p-4"><p className="text-xs font-medium text-navy-500">{label}</p>
    <AnimatePresence mode="popLayout"><motion.p key={String(value)} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className={`mt-1 text-3xl font-semibold tabular-nums ${TONE[tone]}`}>{value}</motion.p></AnimatePresence>
    {hint && <p className="mt-1 text-xs text-navy-300">{hint}</p>}</div>
);
export const SignalBar = ({ v, band }: { v: number | null; band: string }) => v === null ? <span className="text-xs text-amber">No readings</span> : (
  <div className="flex items-center gap-2"><div className="h-1.5 w-16 overflow-hidden rounded-full bg-navy-100"><div className={`h-full rounded-full ${band === "elevated" ? "bg-urgent" : band === "moderate" ? "bg-amber" : "bg-ok"}`} style={{ width: `${Math.round(v * 100)}%` }} /></div><span className="w-9 text-xs tabular-nums text-navy-500">{Math.round(v * 100)}%</span></div>
);
export const VitalChips = ({ v }: { v: Vitals }) => (
  <div className="flex flex-wrap gap-x-2 gap-y-0.5 text-xs">{VITALS.filter((x) => x.key !== "diastolic_bp").map((x) => {
    const val = x.key === "systolic_bp" ? (v.systolic_bp === null && v.diastolic_bp === null ? null : `${v.systolic_bp ?? "—"}/${v.diastolic_bp ?? "—"}`) : v[x.key];
    return <span key={x.key} title={val === null ? `${x.label}: Not recorded` : x.label} className={val === null ? "text-amber" : "text-navy-700"}><span className="text-navy-300">{x.key === "systolic_bp" ? "BP" : x.short}</span> {val ?? "—"}</span>;
  })}</div>
);
export const Modal = ({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) => (
  <AnimatePresence>{open && (
    <motion.div className="fixed inset-0 z-50 flex items-end justify-center bg-navy/40 p-0 sm:items-center sm:p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
      <motion.div role="dialog" aria-label={title} className="card max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-b-none p-6 sm:rounded-b-2xl" initial={{ y: 24 }} animate={{ y: 0 }} exit={{ y: 24 }} onClick={(e) => e.stopPropagation()}>
        <h2 className="mb-4 text-lg font-semibold">{title}</h2>{children}</motion.div></motion.div>)}</AnimatePresence>
);
