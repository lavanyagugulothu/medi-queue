import { useEffect, useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { Activity, Bell, History, LayoutDashboard, ListOrdered, Menu, Settings, ShieldAlert, Sparkles, UserPlus, X } from "lucide-react";
import { api } from "../services/api";
import { usePolling } from "../hooks/usePolling";
import { getStaff } from "../utils/format";

const NAV = [
  { to: "/", label: "Overview", icon: LayoutDashboard }, { to: "/queue", label: "Patient Queue", icon: ListOrdered },
  { to: "/register", label: "Register Patient", icon: UserPlus }, { to: "/monitoring", label: "Live Monitoring", icon: Activity },
  { to: "/explanations", label: "AI Explanations", icon: Sparkles }, { to: "/audit", label: "Audit History", icon: History }, { to: "/settings", label: "Settings", icon: Settings },
];

export default function AppLayout() {
  const [open, setOpen] = useState(false); const [bell, setBell] = useState(false); const [now, setNow] = useState(new Date()); const nav = useNavigate();
  const { data: s, error } = usePolling(api.stats, [], 4000);
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 1000); return () => clearInterval(t); }, []);
  const alerts = s?.deterioration_alerts ?? [];
  const side = (
    <nav className="flex h-full flex-col gap-1 p-3">
      {NAV.map(({ to, label, icon: I }) => (
        <NavLink key={to} to={to} end={to === "/"} onClick={() => setOpen(false)}
          className={({ isActive }) => `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${isActive ? "bg-navy text-white" : "text-navy-500 hover:bg-navy-50 hover:text-navy"}`}><I className="h-4 w-4" />{label}</NavLink>))}
      <div className="mt-auto rounded-xl bg-amber-soft p-3 text-xs text-amber"><ShieldAlert className="mb-1 h-4 w-4" />Decision-support demo. Not a clinical system. All patients are simulated; staff make every decision.</div>
    </nav>);
  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-40 flex items-center gap-3 border-b border-navy-100 bg-white/90 px-4 py-3 backdrop-blur">
        <button className="btn btn-ghost !px-2 lg:hidden" aria-label="Menu" onClick={() => setOpen(!open)}>{open ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}</button>
        <div className="flex items-center gap-2"><div className="grid h-8 w-8 place-items-center rounded-lg bg-navy text-sm font-bold text-white">T</div><span className="text-lg font-semibold tracking-tight">TECHNOVA</span></div>
        <div className="ml-2 hidden items-center gap-2 rounded-full bg-navy-50 px-3 py-1 text-xs sm:flex">
          <span className={`h-2 w-2 rounded-full ${error ? "bg-urgent" : "bg-ok"}`} />{error ? "Backend offline" : `Demo ED · ${s?.kpis.total ?? 0} patients · ${s?.kpis.high_priority ?? 0} flagged for immediate review`}</div>
        <div className="ml-auto flex items-center gap-3">
          <div className="hidden text-right text-xs leading-tight md:block"><div className="font-medium">{now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}</div><div className="text-navy-500">{now.toLocaleDateString([], { dateStyle: "medium" })}</div></div>
          <div className="relative"><button className="btn btn-ghost relative !px-2" aria-label="Notifications" onClick={() => setBell(!bell)}><Bell className="h-4 w-4" />{alerts.length > 0 && <span className="absolute -right-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-urgent px-1 text-[10px] text-white">{alerts.length}</span>}</button>
            {bell && <div className="card absolute right-0 mt-2 w-72 p-2 ring-1 ring-navy-100"><p className="px-2 py-1 text-xs font-semibold text-navy-500">Observation changes awaiting staff review</p>
              {alerts.length === 0 && <p className="px-2 py-3 text-sm text-navy-500">Nothing new.</p>}
              {alerts.map((a) => <button key={a.patient_id} className="block w-full rounded-lg px-2 py-2 text-left text-sm hover:bg-navy-50" onClick={() => { setBell(false); nav(`/patients/${a.patient_id}`); }}><b>{a.patient_id}</b> · {a.changes[0]?.text ?? "Review suggestion changed"}</button>)}</div>}</div>
          <div className="flex items-center gap-2"><div className="grid h-8 w-8 place-items-center rounded-full bg-brand-soft text-xs font-semibold text-brand">{getStaff().slice(0, 1)}</div><span className="hidden text-sm sm:block">{getStaff()}</span></div>
        </div>
      </header>
      <div className="mx-auto flex max-w-[1500px]">
        <aside className="sticky top-[57px] hidden h-[calc(100vh-57px)] w-60 shrink-0 border-r border-navy-100 bg-white lg:block">{side}</aside>
        {open && <aside className="fixed inset-x-0 bottom-0 top-[57px] z-30 bg-white lg:hidden">{side}</aside>}
        <main className="min-w-0 flex-1 p-4 sm:p-6 lg:p-8"><Outlet /></main>
      </div>
    </div>);
}
