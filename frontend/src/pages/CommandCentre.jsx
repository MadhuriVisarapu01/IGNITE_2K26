import React, { useState } from "react";
import {
  Activity,
  AlertOctagon,
  AlertTriangle,
  ArrowRight,
  Bell,
  CheckCircle2,
  Clock,
  Cpu,
  Flame,
  HeartPulse,
  Layers,
  Play,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Truck,
  Waves,
  Zap,
} from "lucide-react";
import CategoryBadge from "../components/CategoryBadge";
import EmergencyMap from "../components/EmergencyMap";
import PriorityBadge from "../components/PriorityBadge";
import StatusBadge from "../components/StatusBadge";
import { useAuth } from "../context/AuthContext";

const FILTER_OPTIONS = [
  { id: "ALL", label: "All" },
  { id: "CRITICAL", label: "Critical" },
  { id: "HIGH", label: "High" },
  { id: "MEDIUM", label: "Medium" },
  { id: "LOW", label: "Low" },
  { id: "ASSIGNED", label: "Assigned" },
  { id: "UNASSIGNED", label: "Unassigned" },
];

export default function CommandCentre({
  incidents,
  resources,
  optimization,
  notifications,
  analytics,
  loading,
  onSelectIncident,
  onRunOptimization,
  onApproveAssignment,
  onSimulate,
  onSimulateFailure,
  onResetSimulation,
  onRequireAuth,
  connectionStatus = "Connected",
  lastUpdate = null,
  networkError = "",
}) {
  const { user } = useAuth();
  const [filter, setFilter] = useState("ALL");
  const [selectedId, setSelectedId] = useState(null);
  const [focusCenter, setFocusCenter] = useState(null);
  const [busyAction, setBusyAction] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [showAllRecommendations, setShowAllRecommendations] = useState(true);

  const canOperate = Boolean(user && (user.role === "responder" || user.role === "admin"));

  const filteredIncidents = incidents.filter((inc) => {
    const statusUp = String(inc.status || "").toUpperCase();
    const prioUp = String(inc.priority || "MEDIUM").toUpperCase();
    if (filter === "ALL") return true;
    if (["CRITICAL", "HIGH", "MEDIUM", "LOW"].includes(filter)) return prioUp === filter;
    if (filter === "ASSIGNED") return Boolean(inc.assigned_resource) || statusUp === "ASSIGNED" || statusUp === "EN_ROUTE";
    if (filter === "UNASSIGNED") return !inc.assigned_resource && ["REPORTED", "UNDER_REVIEW", "APPROVED"].includes(statusUp);
    return true;
  });

  const activeIncident =
    incidents.find((i) => (i.incident_id || i.id) === selectedId) ||
    filteredIncidents[0] ||
    null;

  const activeIncId = activeIncident ? activeIncident.incident_id || activeIncident.id : null;
  const recommendations = optimization?.recommended_assignments || [];
  const activeRecommendation = recommendations.find((r) => r.incident_id === activeIncId);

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

  const statCards = [
    {
      label: "Active Incidents",
      value: analytics?.active_incidents ?? 0,
      sub: "Live monitored",
      icon: ShieldAlert,
      border: "border-slate-700",
      iconBg: "bg-slate-800 text-slate-200",
      valColor: "text-white",
    },
    {
      label: "Critical Incidents",
      value: analytics?.critical_incidents ?? 0,
      sub: "Immediate priority",
      icon: AlertOctagon,
      border: "border-red-500/40",
      iconBg: "bg-red-500/15 text-red-400",
      valColor: "text-red-400",
    },
    {
      label: "Available Resources",
      value: availableResCount,
      sub: "Ready for dispatch",
      icon: Truck,
      border: "border-emerald-500/40",
      iconBg: "bg-emerald-500/15 text-emerald-400",
      valColor: "text-emerald-400",
    },
    {
      label: "Assigned Resources",
      value: assignedResCount,
      sub: "Active deployments",
      icon: CheckCircle2,
      border: "border-blue-500/40",
      iconBg: "bg-blue-500/15 text-blue-400",
      valColor: "text-blue-400",
    },
    {
      label: "Unassigned Incidents",
      value: analytics?.unassigned_incidents ?? 0,
      sub: "Awaiting allocation",
      icon: AlertTriangle,
      border: "border-amber-500/40",
      iconBg: "bg-amber-500/15 text-amber-400",
      valColor: "text-amber-400",
    },
    {
      label: "Average Estimated ETA",
      value: `${optimization?.avg_estimated_response_time_min ?? analytics?.avg_estimated_response_time_min ?? 0}m`,
      sub: "OR-Tools optimal",
      icon: Clock,
      border: "border-sky-500/40",
      iconBg: "bg-sky-500/15 text-sky-400",
      valColor: "text-sky-300",
    },
  ];

  return (
    <div className="space-y-5">
      {/* 6 HORIZONTAL KPI CARDS */}
      <section aria-label="Command Centre Statistics" className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className={`bg-[#111C30] rounded-xl p-4 border ${card.border} shadow-lg flex flex-col justify-between`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  {card.label}
                </span>
                <span className={`p-1.5 rounded-lg ${card.iconBg}`}>
                  <Icon className="w-4 h-4" aria-hidden="true" />
                </span>
              </div>
              <div className="mt-2">
                <div className={`text-2xl font-extrabold leading-none ${card.valColor}`}>
                  {card.value}
                </div>
                <p className="text-[11px] text-slate-400 mt-1">{card.sub}</p>
              </div>
            </div>
          );
        })}
      </section>

      {/* SIMULATION & OPTIMIZATION CONTROL BAR */}
      <section className="bg-[#111C30] border border-slate-800 rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-blue-400">
            <Zap className="w-4 h-4 text-amber-400" aria-hidden="true" />
            Hackathon Simulation &amp; OR-Tools Control Bar
            {!canOperate && (
              <button
                type="button"
                onClick={onRequireAuth}
                className="ml-2 text-[11px] font-semibold text-amber-300 underline hover:text-amber-200"
              >
                Sign in as Responder/Admin to operate
              </button>
            )}
          </div>
          {optimization && (
            <span className="text-xs font-semibold text-emerald-400">
              OR-Tools Score: <strong>{optimization.optimization_score}/100</strong> •{" "}
              {recommendations.length} Recommendations
            </span>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={Boolean(busyAction)}
            onClick={() => runAction("opt", () => onRunOptimization("Operator triggered OR-Tools"))}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold shadow"
          >
            <Play className="w-3.5 h-3.5" aria-hidden="true" />
            Run Optimization
          </button>
          <button
            type="button"
            disabled={Boolean(busyAction)}
            onClick={() => runAction("accident", () => onSimulate("accident"))}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800/90 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-100"
          >
            <ShieldAlert className="w-3.5 h-3.5 text-orange-400" aria-hidden="true" />
            + Road Accident
          </button>
          <button
            type="button"
            disabled={Boolean(busyAction)}
            onClick={() => runAction("fire", () => onSimulate("fire"))}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800/90 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-100"
          >
            <Flame className="w-3.5 h-3.5 text-red-400" aria-hidden="true" />
            + Fire Emergency
          </button>
          <button
            type="button"
            disabled={Boolean(busyAction)}
            onClick={() => runAction("medical", () => onSimulate("medical"))}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800/90 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-100"
          >
            <HeartPulse className="w-3.5 h-3.5 text-rose-400" aria-hidden="true" />
            + Medical
          </button>
          <button
            type="button"
            disabled={Boolean(busyAction)}
            onClick={() => runAction("flood", () => onSimulate("flood"))}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800/90 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-100"
          >
            <Waves className="w-3.5 h-3.5 text-sky-400" aria-hidden="true" />
            + Flood
          </button>
          <button
            type="button"
            disabled={Boolean(busyAction)}
            onClick={() => runAction("multiple", () => onSimulate("multiple"))}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800/90 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-100"
          >
            <Layers className="w-3.5 h-3.5 text-indigo-400" aria-hidden="true" />
            + Multiple
          </button>
          <button
            type="button"
            disabled={Boolean(busyAction)}
            onClick={() => runAction("critical", () => onSimulate("critical"))}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold"
          >
            <AlertOctagon className="w-3.5 h-3.5" aria-hidden="true" />
            + Critical Incident
          </button>
          <button
            type="button"
            disabled={Boolean(busyAction)}
            onClick={() => runAction("fail", onSimulateFailure)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800/90 hover:bg-slate-700 border border-amber-500/50 text-amber-300 text-xs font-semibold"
          >
            <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
            Simulate Resource Failure
          </button>
          <button
            type="button"
            disabled={Boolean(busyAction)}
            onClick={() => runAction("reset", onResetSimulation)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 text-xs font-semibold ml-auto"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            Reset Simulation
          </button>
        </div>

        {errorMsg && (
          <div role="alert" className="p-2.5 rounded-lg bg-red-950/80 border border-red-700 text-xs text-red-200">
            {errorMsg}
          </div>
        )}
      </section>

      {/* THREE-COLUMN COMMAND CENTRE: LEFT QUEUE | CENTRE MAP | RIGHT AI INTELLIGENCE */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-4 items-stretch">
        {/* LEFT COLUMN: INCIDENT QUEUE */}
        <aside className="lg:col-span-3 bg-[#111C30] border border-slate-800 rounded-2xl p-4 flex flex-col max-h-[580px]">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold text-white flex items-center gap-1.5">
              <Activity className="w-4 h-4 text-red-500" aria-hidden="true" />
              Incident Queue ({filteredIncidents.length})
            </h2>
            {loading && <RefreshCw className="w-3.5 h-3.5 animate-spin text-slate-400" />}
          </div>

          <div className="flex flex-wrap gap-1 mb-3">
            {FILTER_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFilter(opt.id)}
                className={`px-2 py-1 rounded text-[11px] font-semibold transition ${
                  filter === opt.id
                    ? "bg-red-600 text-white"
                    : "bg-slate-800/80 text-slate-300 hover:bg-slate-700"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="space-y-2 overflow-y-auto pr-1 flex-1">
            {filteredIncidents.map((inc) => {
              const incId = inc.incident_id || inc.id;
              const isSelected = activeIncId === incId;
              const reportedTime = inc.created_at
                ? new Date(inc.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
                : "";
              return (
                <button
                  key={incId}
                  type="button"
                  onClick={() => {
                    setSelectedId(incId);
                    setFocusCenter([inc.latitude, inc.longitude]);
                  }}
                  className={`w-full text-left p-3 rounded-xl border transition space-y-1.5 ${
                    isSelected
                      ? "bg-red-950/40 border-red-500 shadow-sm"
                      : "bg-[#0B1426] border-slate-800 hover:border-slate-600"
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[10px] font-mono font-bold text-slate-400">{incId}</span>
                    <PriorityBadge priority={inc.priority} />
                  </div>
                  <p className="text-xs font-bold text-white line-clamp-1">{inc.title}</p>
                  <p className="text-[11px] text-slate-400 line-clamp-1">
                    {inc.location_address || `${inc.latitude.toFixed(4)}, ${inc.longitude.toFixed(4)}`}
                  </p>
                  <div className="flex items-center justify-between gap-1 flex-wrap pt-0.5">
                    <CategoryBadge category={String(inc.category || "accident").toLowerCase()} />
                    <StatusBadge status={String(inc.status).toLowerCase()} />
                  </div>
                  <div className="flex items-center justify-between text-[10px] text-slate-400 pt-0.5">
                    <span>{reportedTime}</span>
                    {inc.cluster_id && <span className="font-mono">{inc.cluster_id}</span>}
                  </div>
                </button>
              );
            })}
          </div>
        </aside>

        {/* CENTRE COLUMN: LIVE EMERGENCY MAP */}
        <section className="lg:col-span-6 bg-[#111C30] border border-slate-800 rounded-2xl p-3 flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2 px-1 pb-2.5 text-[11px] text-slate-300">
            <span className="font-bold text-white">Live Emergency Map (OpenStreetMap)</span>
            <div className="flex flex-wrap items-center gap-3">
              <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-red-500 inline-block" /> Incident</span>
              <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-blue-500 inline-block" /> Ambulance</span>
              <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-orange-500 inline-block" /> Fire</span>
              <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" /> Rescue</span>
              <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-purple-500 inline-block" /> Hospital</span>
            </div>
          </div>

          <div className="flex-1 min-h-[480px]">
            <EmergencyMap
              incidents={filteredIncidents}
              resources={resources}
              recommendations={recommendations}
              heightClass="h-[460px]"
              focusCenter={focusCenter}
              onSelectIncident={onSelectIncident}
              connectionStatus={connectionStatus}
              lastUpdate={lastUpdate}
              networkError={networkError}
            />
          </div>
        </section>

        {/* RIGHT COLUMN: AI INTELLIGENCE PANEL */}
        <aside className="md:col-span-2 lg:col-span-3 bg-[#111C30] border border-slate-800 rounded-2xl p-4 space-y-3.5 max-h-[580px] overflow-y-auto">
          <h2 className="text-sm font-bold text-white flex items-center gap-1.5">
            <Cpu className="w-4 h-4 text-blue-400" aria-hidden="true" />
            AI Intelligence Panel
          </h2>

          {activeIncident ? (
            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-mono font-bold text-slate-400">{activeIncId}</span>
                <PriorityBadge priority={activeIncident.priority} />
              </div>
              <h3 className="font-bold text-sm text-white">{activeIncident.title}</h3>
              <p className="text-slate-300 bg-[#0B1426] p-3 rounded-xl border border-slate-800 leading-relaxed">
                {activeIncident.description}
              </p>

              <div className="grid grid-cols-2 gap-2">
                <div className="p-2.5 rounded-xl bg-[#0B1426] border border-slate-800">
                  <span className="text-[10px] uppercase text-slate-400 block">Category</span>
                  <div className="mt-1">
                    <CategoryBadge category={String(activeIncident.category || "accident").toLowerCase()} />
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-[#0B1426] border border-slate-800">
                  <span className="text-[10px] uppercase text-slate-400 block">AI Confidence</span>
                  <span className="text-lg font-extrabold text-blue-400">
                    {Math.round((activeIncident.ai_confidence || 0) * 100)}%
                  </span>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-[#0B1426] border border-slate-800 space-y-1.5">
                <div className="font-bold text-slate-200">
                  Urgency Indicators ({activeIncident.urgency_score}/100)
                </div>
                <ul className="list-disc list-inside text-[11px] text-slate-400 space-y-0.5">
                  {(activeIncident.urgency_indicators || []).map((ind) => (
                    <li key={ind}>{ind}</li>
                  ))}
                </ul>
              </div>

              {activeIncident.potential_duplicate_of && (
                <div className="p-2.5 rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-200">
                  <strong>Potential Duplicate:</strong> Matches {activeIncident.potential_duplicate_of} (
                  {Math.round((activeIncident.duplicate_similarity || 0) * 100)}%).
                </div>
              )}

              {activeRecommendation ? (
                <div className="p-3 rounded-xl bg-blue-950/50 border border-blue-500/40 space-y-2">
                  <div className="font-bold text-blue-300 flex items-center justify-between">
                    <span>Recommended Resource</span>
                    <span className="font-mono text-white">{activeRecommendation.estimated_travel_time_min}m ETA</span>
                  </div>
                  <p className="font-semibold text-white">{activeRecommendation.resource_name}</p>
                  <p className="text-[11px] text-slate-300">{activeRecommendation.explanation}</p>
                  {activeRecommendation.approval_status === "PENDING_APPROVAL" ? (
                    <button
                      type="button"
                      disabled={Boolean(busyAction)}
                      onClick={() =>
                        runAction("approve", () => onApproveAssignment(activeRecommendation.assignment_id))
                      }
                      className="w-full py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white font-bold text-xs flex items-center justify-center gap-1.5"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                      Approve Human Allocation
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-emerald-400 font-bold">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Approved
                    </span>
                  )}
                </div>
              ) : (
                <div className="p-2.5 rounded-xl bg-[#0B1426] border border-slate-800 text-slate-400 text-[11px]">
                  {activeIncident.assigned_resource
                    ? `Assigned to ${activeIncident.assigned_resource}`
                    : "Run Optimization to compute OR-Tools resource recommendation."}
                </div>
              )}

              <button
                type="button"
                onClick={() => onSelectIncident(activeIncident)}
                className="w-full py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white font-semibold text-xs"
              >
                Inspect Full Incident Details
              </button>
            </div>
          ) : (
            <p className="text-xs text-slate-400">Select an incident from the queue.</p>
          )}
        </aside>
      </div>

      {/* RESOURCE OPTIMIZATION PANEL */}
      <section className="bg-[#111C30] border border-slate-800 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Truck className="w-4 h-4 text-blue-400" aria-hidden="true" />
              Resource Optimization Panel (Google OR-Tools)
            </h3>
            <p className="text-xs text-slate-400">
              {optimization?.trigger_reason || "Constraint-based multi-objective optimization requiring operator approval."}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={Boolean(busyAction)}
              onClick={() => runAction("opt", () => onRunOptimization("Manual optimization"))}
              className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold"
            >
              Run Optimization
            </button>
            <button
              type="button"
              onClick={() => setShowAllRecommendations(!showAllRecommendations)}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-semibold"
            >
              {showAllRecommendations ? "Hide Recommendations" : "View Recommendations"}
            </button>
            <button
              type="button"
              disabled={Boolean(busyAction)}
              onClick={() => runAction("recalc", () => onRunOptimization("Recalculated by operator"))}
              className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold"
            >
              Recalculate
            </button>
          </div>
        </div>

        {/* Optimization Summary Metrics */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
          <div className="p-3 rounded-xl bg-[#0B1426] border border-slate-800">
            <span className="text-slate-400 block">Incidents Evaluated</span>
            <span className="text-lg font-bold text-white">
              {recommendations.length + (optimization?.unassigned_incidents?.length || 0)}
            </span>
          </div>
          <div className="p-3 rounded-xl bg-[#0B1426] border border-slate-800">
            <span className="text-slate-400 block">Available Resources</span>
            <span className="text-lg font-bold text-emerald-400">{availableResCount}</span>
          </div>
          <div className="p-3 rounded-xl bg-[#0B1426] border border-slate-800">
            <span className="text-slate-400 block">Recommended</span>
            <span className="text-lg font-bold text-blue-400">{recommendations.length}</span>
          </div>
          <div className="p-3 rounded-xl bg-[#0B1426] border border-slate-800">
            <span className="text-slate-400 block">Unassigned</span>
            <span className="text-lg font-bold text-amber-400">
              {optimization?.unassigned_incidents?.length || 0}
            </span>
          </div>
          <div className="p-3 rounded-xl bg-[#0B1426] border border-slate-800">
            <span className="text-slate-400 block">Avg Response ETA</span>
            <span className="text-lg font-bold text-sky-300">
              {optimization?.avg_estimated_response_time_min ?? 0} min
            </span>
          </div>
        </div>

        {showAllRecommendations && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400 uppercase">
                  <th className="py-2.5 pr-3">Incident ID</th>
                  <th className="py-2.5 pr-3">Category</th>
                  <th className="py-2.5 pr-3">Recommended Resource</th>
                  <th className="py-2.5 pr-3">ETA</th>
                  <th className="py-2.5 text-right">Status / Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {recommendations.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-slate-400">
                      Click <strong>Run Optimization</strong> to compute OR-Tools assignments.
                    </td>
                  </tr>
                ) : (
                  recommendations.map((rec) => (
                    <tr key={rec.assignment_id} className="hover:bg-slate-800/40">
                      <td className="py-3 pr-3">
                        <div className="font-mono font-bold text-white">{rec.incident_id}</div>
                        <div className="text-slate-400 line-clamp-1">{rec.incident_title}</div>
                      </td>
                      <td className="py-3 pr-3">
                        <CategoryBadge category={String(rec.incident_category).toLowerCase()} />
                      </td>
                      <td className="py-3 pr-3 font-semibold text-white">
                        {rec.resource_name}
                        <span className="block text-[11px] font-normal text-slate-400">{rec.resource_category}</span>
                      </td>
                      <td className="py-3 pr-3 font-mono text-sky-300">
                        {rec.estimated_travel_time_min}m ({rec.distance_km} km)
                      </td>
                      <td className="py-3 text-right">
                        {rec.approval_status === "APPROVED" ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-bold">
                            Approved
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              runAction("approve", () => onApproveAssignment(rec.assignment_id))
                            }
                            className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white font-bold"
                          >
                            Approve Recommendation
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* DYNAMIC REALLOCATION & SYSTEM ACTIVITY TIMELINE */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-6 bg-[#111C30] border border-slate-800 rounded-2xl p-5 space-y-3">
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <RefreshCw className="w-4 h-4 text-amber-400" aria-hidden="true" />
            Dynamic Reallocation Comparison
          </h3>
          {optimization?.reallocation_changes?.length > 0 ? (
            <div className="space-y-2.5">
              {optimization.reallocation_changes.map((chg, idx) => (
                <div
                  key={`${chg.incident_id}-${idx}`}
                  className="p-3.5 rounded-xl bg-[#0B1426] border border-amber-500/40 text-xs space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-bold text-white">{chg.incident_id}</span>
                    <span className="text-[11px] font-semibold text-amber-300">Re-optimized</span>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="px-2 py-1 rounded bg-slate-800 text-slate-300 font-mono">
                      Previous: {chg.previous_resource_id || "None"}
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                    <span className="px-2 py-1 rounded bg-blue-500/20 text-blue-300 border border-blue-500/40 font-mono">
                      Updated: {chg.new_resource_id || "Unassigned"}
                    </span>
                  </div>
                  <p className="text-slate-400">{chg.reason_for_change}</p>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-400 p-4 rounded-xl bg-[#0B1426] border border-slate-800">
              No reallocation diffs yet. Trigger <strong>Simulate Resource Failure</strong> or add a <strong>+ Critical Incident</strong> to observe live before-and-after OR-Tools re-optimization.
            </p>
          )}
        </section>

        <section className="lg:col-span-6 bg-[#111C30] border border-slate-800 rounded-2xl p-5 space-y-3 max-h-[320px] overflow-y-auto">
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <Bell className="w-4 h-4 text-red-400" aria-hidden="true" />
            System Activity &amp; Notifications
          </h3>
          <div className="space-y-2">
            {notifications.map((n) => (
              <div
                key={n.id}
                className="p-3 rounded-xl border border-slate-800 bg-[#0B1426] text-xs space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-white">{n.title}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                      n.severity === "CRITICAL"
                        ? "bg-red-500/20 text-red-300"
                        : n.severity === "WARNING"
                        ? "bg-amber-500/20 text-amber-300"
                        : "bg-blue-500/20 text-blue-300"
                    }`}
                  >
                    {n.severity}
                  </span>
                </div>
                <p className="text-slate-400">{n.message}</p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
