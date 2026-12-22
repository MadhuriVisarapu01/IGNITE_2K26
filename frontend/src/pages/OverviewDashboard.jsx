import React, { useState } from "react";
import {
  Activity,
  AlertOctagon,
  AlertTriangle,
  Bell,
  CheckCircle2,
  Clock,
  Flame,
  HeartPulse,
  Layers,
  Play,
  RotateCcw,
  ShieldAlert,
  Truck,
  Waves,
  Zap,
} from "lucide-react";
import AnimatedNumber from "../components/AnimatedNumber";
import CategoryBadge from "../components/CategoryBadge";
import EmergencyMap from "../components/EmergencyMap";
import PriorityBadge from "../components/PriorityBadge";
import StatusBadge from "../components/StatusBadge";
import { useAuth } from "../context/AuthContext";

export default function OverviewDashboard({
  incidents,
  resources,
  optimization,
  notifications,
  analytics,
  onSelectIncident,
  onRunOptimization,
  onSimulate,
  onSimulateFailure,
  onResetSimulation,
  onRequireAuth,
  connectionStatus,
  lastUpdate,
  networkError,
}) {
  const { user } = useAuth();
  const [focusCenter, setFocusCenter] = useState(null);
  const [busyAction, setBusyAction] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  const canOperate = Boolean(user && (user.role === "responder" || user.role === "admin"));
  const recommendations = optimization?.recommended_assignments || [];
  const availableResCount = resources.filter((r) => r.availability === "AVAILABLE").length;
  const assignedResCount = resources.filter((r) => r.availability === "ASSIGNED" || r.availability === "BUSY").length;

  const runAction = async (label, fn) => {
    if (!canOperate) {
      onRequireAuth();
      return;
    }
    setErrorMsg("");
    setBusyAction(label);
    try {
      await fn();
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setBusyAction("");
    }
  };

  const kpis = [
    {
      label: "Active Incidents",
      value: analytics?.active_incidents ?? 0,
      icon: ShieldAlert,
      accent: "text-white",
      iconClass: "bg-slate-800 text-slate-200",
      ring: "border-white/[0.08]",
    },
    {
      label: "Critical Emergencies",
      value: analytics?.critical_incidents ?? 0,
      icon: AlertOctagon,
      accent: "text-red-400",
      iconClass: "bg-red-500/15 text-red-400",
      ring: "border-red-500/30",
    },
    {
      label: "Available Resources",
      value: availableResCount,
      icon: Truck,
      accent: "text-emerald-400",
      iconClass: "bg-emerald-500/15 text-emerald-400",
      ring: "border-emerald-500/30",
    },
    {
      label: "Assigned Resources",
      value: assignedResCount,
      icon: CheckCircle2,
      accent: "text-blue-400",
      iconClass: "bg-blue-500/15 text-blue-400",
      ring: "border-blue-500/30",
    },
    {
      label: "Unassigned Incidents",
      value: analytics?.unassigned_incidents ?? 0,
      icon: AlertTriangle,
      accent: "text-amber-400",
      iconClass: "bg-amber-500/15 text-amber-400",
      ring: "border-amber-500/30",
    },
    {
      label: "Average Est. ETA",
      value: optimization?.avg_estimated_response_time_min ?? analytics?.avg_estimated_response_time_min ?? 0,
      suffix: "m",
      icon: Clock,
      accent: "text-sky-300",
      iconClass: "bg-sky-500/15 text-sky-400",
      ring: "border-sky-500/30",
    },
  ];

  return (
    <div className="space-y-5 animate-page-enter">
      {/* 6 KPI CARDS */}
      <section aria-label="Overview KPIs" className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3.5">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div key={kpi.label} className={`glass-card rounded-2xl p-4 border ${kpi.ring}`}>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  {kpi.label}
                </span>
                <span className={`p-2 rounded-xl ${kpi.iconClass}`}>
                  <Icon className="w-4 h-4" aria-hidden="true" />
                </span>
              </div>
              <div className={`text-2xl font-extrabold mt-2.5 ${kpi.accent}`}>
                <AnimatedNumber value={kpi.value} suffix={kpi.suffix || ""} />
              </div>
            </div>
          );
        })}
      </section>

      {/* SIMULATION & DISPATCH BAR */}
      <section className="glass-panel rounded-2xl p-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-blue-400">
            <Zap className="w-3.5 h-3.5 text-amber-400" />
            Rapid Simulation &amp; Optimization Controls
            {!canOperate && (
              <button
                type="button"
                onClick={onRequireAuth}
                className="ml-2 text-[11px] font-semibold text-amber-300 underline"
              >
                Sign in as Responder/Admin
              </button>
            )}
          </div>
          {optimization && (
            <span className="text-xs text-emerald-400 font-semibold">
              OR-Tools Score: <strong>{optimization.optimization_score}/100</strong>
            </span>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={Boolean(busyAction)}
            onClick={() => runAction("opt", () => onRunOptimization("Overview optimization run"))}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold"
          >
            <Play className="w-3.5 h-3.5" /> Run Optimization
          </button>
          <button
            type="button"
            disabled={Boolean(busyAction)}
            onClick={() => runAction("acc", () => onSimulate("accident"))}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-xs font-medium text-slate-200"
          >
            <ShieldAlert className="w-3.5 h-3.5 text-orange-400" /> + Accident
          </button>
          <button
            type="button"
            disabled={Boolean(busyAction)}
            onClick={() => runAction("fire", () => onSimulate("fire"))}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-xs font-medium text-slate-200"
          >
            <Flame className="w-3.5 h-3.5 text-red-400" /> + Fire
          </button>
          <button
            type="button"
            disabled={Boolean(busyAction)}
            onClick={() => runAction("med", () => onSimulate("medical"))}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-xs font-medium text-slate-200"
          >
            <HeartPulse className="w-3.5 h-3.5 text-rose-400" /> + Medical
          </button>
          <button
            type="button"
            disabled={Boolean(busyAction)}
            onClick={() => runAction("flood", () => onSimulate("flood"))}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-xs font-medium text-slate-200"
          >
            <Waves className="w-3.5 h-3.5 text-sky-400" /> + Flood
          </button>
          <button
            type="button"
            disabled={Boolean(busyAction)}
            onClick={() => runAction("multi", () => onSimulate("multiple"))}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-xs font-medium text-slate-200"
          >
            <Layers className="w-3.5 h-3.5 text-indigo-400" /> + Multiple
          </button>
          <button
            type="button"
            disabled={Boolean(busyAction)}
            onClick={() => runAction("crit", () => onSimulate("critical"))}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-amber-600/90 hover:bg-amber-600 text-white text-xs font-bold"
          >
            <AlertOctagon className="w-3.5 h-3.5" /> + Critical
          </button>
          <button
            type="button"
            disabled={Boolean(busyAction)}
            onClick={() => runAction("fail", onSimulateFailure)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-amber-500/40 text-amber-300 text-xs font-semibold"
          >
            <AlertTriangle className="w-3.5 h-3.5" /> Simulate Failure
          </button>
          <button
            type="button"
            disabled={Boolean(busyAction)}
            onClick={() => runAction("reset", onResetSimulation)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/[0.03] hover:bg-white/[0.08] border border-white/[0.08] text-slate-300 text-xs font-semibold ml-auto"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Reset
          </button>
        </div>

        {errorMsg && (
          <div role="alert" className="p-2.5 rounded-lg bg-red-950/80 border border-red-700 text-xs text-red-200">
            {errorMsg}
          </div>
        )}
      </section>

      {/* MAIN WORKSPACE: ~65% LIVE EMERGENCY MAP + ~35% INCIDENT FEED & REAL-TIME ACTIVITY */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <section className="lg:col-span-8 glass-panel rounded-2xl p-3.5 flex flex-col">
          <EmergencyMap
            incidents={incidents}
            resources={resources}
            recommendations={recommendations}
            heightClass="h-[520px]"
            focusCenter={focusCenter}
            onSelectIncident={onSelectIncident}
            connectionStatus={connectionStatus}
            lastUpdate={lastUpdate}
            networkError={networkError}
          />
        </section>

        <div className="lg:col-span-4 flex flex-col gap-5">
          {/* Active Incidents Mini Queue */}
          <section className="glass-panel rounded-2xl p-4 flex flex-col max-h-[300px]">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 mb-3 flex items-center gap-2">
              <Activity className="w-4 h-4 text-red-500" />
              Priority Incident Queue ({incidents.length})
            </h3>
            <div className="space-y-2 overflow-y-auto pr-1 flex-1">
              {incidents.map((inc) => {
                const incId = inc.incident_id || inc.id;
                return (
                  <button
                    key={incId}
                    type="button"
                    onClick={() => setFocusCenter([inc.latitude, inc.longitude])}
                    className="w-full text-left p-2.5 rounded-xl bg-white/[0.03] hover:bg-white/[0.07] border border-white/[0.06] transition space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-mono font-bold text-slate-400">{incId}</span>
                      <PriorityBadge priority={inc.priority} />
                    </div>
                    <p className="text-xs font-semibold text-white line-clamp-1">{inc.title}</p>
                    <div className="flex items-center justify-between gap-1">
                      <CategoryBadge category={String(inc.category || "accident").toLowerCase()} />
                      <StatusBadge status={String(inc.status).toLowerCase()} />
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Real-Time Activity Feed */}
          <section className="glass-panel rounded-2xl p-4 flex flex-col flex-1 max-h-[290px]">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 mb-3 flex items-center gap-2">
              <Bell className="w-4 h-4 text-blue-400" />
              Real-Time Activity Feed
            </h3>
            <div className="space-y-2 overflow-y-auto pr-1 flex-1">
              {notifications.map((n) => (
                <div
                  key={n.id}
                  className="p-2.5 rounded-xl bg-white/[0.03] border border-white/[0.06] text-xs space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-white line-clamp-1">{n.title}</span>
                    <span className="text-[10px] font-mono text-slate-400 shrink-0">
                      {n.created_at ? new Date(n.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : ""}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 line-clamp-2">{n.message}</p>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
