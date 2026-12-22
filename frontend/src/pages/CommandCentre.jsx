import React, { useState } from "react";
import {
  Activity,
  AlertOctagon,
  AlertTriangle,
  Bell,
  CheckCircle2,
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
  { id: "ALL", label: "All Incidents" },
  { id: "CRITICAL", label: "Critical" },
  { id: "HIGH", label: "High" },
  { id: "MEDIUM", label: "Medium" },
  { id: "LOW", label: "Low" },
  { id: "ASSIGNED", label: "Assigned" },
  { id: "UNASSIGNED", label: "Unassigned" },
  { id: "RESOLVED", label: "Resolved" },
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
}) {
  const { user } = useAuth();
  const [filter, setFilter] = useState("ALL");
  const [selectedId, setSelectedId] = useState(null);
  const [focusCenter, setFocusCenter] = useState(null);
  const [busyAction, setBusyAction] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  const canOperate = Boolean(user && (user.role === "responder" || user.role === "admin"));

  const filteredIncidents = incidents.filter((inc) => {
    const statusUp = String(inc.status || "").toUpperCase();
    const prioUp = String(inc.priority || "MEDIUM").toUpperCase();
    if (filter === "ALL") return true;
    if (["CRITICAL", "HIGH", "MEDIUM", "LOW"].includes(filter)) return prioUp === filter;
    if (filter === "ASSIGNED") return Boolean(inc.assigned_resource) || statusUp === "ASSIGNED" || statusUp === "EN_ROUTE";
    if (filter === "UNASSIGNED") return !inc.assigned_resource && ["REPORTED", "UNDER_REVIEW", "APPROVED"].includes(statusUp);
    if (filter === "RESOLVED") return statusUp === "RESOLVED" || statusUp === "CLOSED";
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

  return (
    <div className="space-y-5">
      {/* TOP STATISTICS (6 KPI Cards) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="bg-white text-slate-900 rounded-xl p-4 shadow border border-slate-200">
          <p className="text-[11px] font-bold uppercase text-slate-500">Active Incidents</p>
          <p className="text-2xl font-extrabold text-slate-900 mt-1">{analytics?.active_incidents ?? 0}</p>
        </div>
        <div className="bg-white text-slate-900 rounded-xl p-4 shadow border-l-4 border-l-red-600 border border-slate-200">
          <p className="text-[11px] font-bold uppercase text-red-600">Critical</p>
          <p className="text-2xl font-extrabold text-red-600 mt-1">{analytics?.critical_incidents ?? 0}</p>
        </div>
        <div className="bg-white text-slate-900 rounded-xl p-4 shadow border-l-4 border-l-emerald-600 border border-slate-200">
          <p className="text-[11px] font-bold uppercase text-emerald-700">Available Resources</p>
          <p className="text-2xl font-extrabold text-emerald-700 mt-1">{availableResCount}</p>
        </div>
        <div className="bg-white text-slate-900 rounded-xl p-4 shadow border-l-4 border-l-blue-600 border border-slate-200">
          <p className="text-[11px] font-bold uppercase text-blue-700">Assigned Resources</p>
          <p className="text-2xl font-extrabold text-blue-700 mt-1">{assignedResCount}</p>
        </div>
        <div className="bg-white text-slate-900 rounded-xl p-4 shadow border-l-4 border-l-orange-500 border border-slate-200">
          <p className="text-[11px] font-bold uppercase text-orange-600">Unassigned</p>
          <p className="text-2xl font-extrabold text-orange-600 mt-1">{analytics?.unassigned_incidents ?? 0}</p>
        </div>
        <div className="bg-white text-slate-900 rounded-xl p-4 shadow border border-slate-200">
          <p className="text-[11px] font-bold uppercase text-slate-500">Avg Est. ETA</p>
          <p className="text-2xl font-extrabold text-slate-900 mt-1">
            {optimization?.avg_estimated_response_time_min ?? analytics?.avg_estimated_response_time_min ?? 0}m
          </p>
        </div>
      </div>

      {/* SIMULATION & OPTIMIZATION CONTROL BAR */}
      <div className="bg-[#111B36] border border-slate-700/80 rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-sky-300">
            <Zap className="w-4 h-4 text-amber-400" aria-hidden="true" />
            Simulation &amp; OR-Tools Control Bar
            {!canOperate && (
              <span className="text-[11px] font-normal text-amber-300 ml-1">
                (Sign in as Responder/Admin to trigger actions)
              </span>
            )}
          </div>
          {optimization && (
            <span className="text-xs font-semibold text-emerald-300">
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
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold"
          >
            <Play className="w-3.5 h-3.5" aria-hidden="true" />
            Run Optimization
          </button>
          <button
            type="button"
            disabled={Boolean(busyAction)}
            onClick={() => runAction("accident", () => onSimulate("accident"))}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-semibold text-slate-100"
          >
            <ShieldAlert className="w-3.5 h-3.5 text-orange-400" aria-hidden="true" />
            + Road Accident
          </button>
          <button
            type="button"
            disabled={Boolean(busyAction)}
            onClick={() => runAction("fire", () => onSimulate("fire"))}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-semibold text-slate-100"
          >
            <Flame className="w-3.5 h-3.5 text-red-400" aria-hidden="true" />
            + Fire Emergency
          </button>
          <button
            type="button"
            disabled={Boolean(busyAction)}
            onClick={() => runAction("medical", () => onSimulate("medical"))}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-semibold text-slate-100"
          >
            <HeartPulse className="w-3.5 h-3.5 text-rose-400" aria-hidden="true" />
            + Medical Emergency
          </button>
          <button
            type="button"
            disabled={Boolean(busyAction)}
            onClick={() => runAction("flood", () => onSimulate("flood"))}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-semibold text-slate-100"
          >
            <Waves className="w-3.5 h-3.5 text-sky-400" aria-hidden="true" />
            + Flood Emergency
          </button>
          <button
            type="button"
            disabled={Boolean(busyAction)}
            onClick={() => runAction("multiple", () => onSimulate("multiple"))}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-semibold text-slate-100"
          >
            <Layers className="w-3.5 h-3.5 text-indigo-400" aria-hidden="true" />
            + Multiple Incidents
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
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-amber-600/60 text-amber-300 text-xs font-semibold"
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
          <div role="alert" className="p-2.5 rounded-lg bg-red-950 border border-red-700 text-xs text-red-200">
            {errorMsg}
          </div>
        )}
      </div>

      {/* FILTER PILLS */}
      <div className="flex flex-wrap items-center gap-1.5">
        {FILTER_OPTIONS.map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => setFilter(opt.id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
              filter === opt.id
                ? "bg-red-600 text-white"
                : "bg-[#111B36] text-slate-300 hover:bg-slate-800 border border-slate-700"
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {/* MAIN 3-COLUMN COMMAND CENTRE: LEFT QUEUE | CENTRE MAP | RIGHT INTELLIGENCE */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT PANEL: Live Incident Queue */}
        <aside className="lg:col-span-3 bg-white text-slate-900 rounded-2xl shadow-xl border border-slate-200 p-4 flex flex-col max-h-[560px]">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold flex items-center gap-1.5">
              <Activity className="w-4 h-4 text-red-600" aria-hidden="true" />
              Live Queue ({filteredIncidents.length})
            </h2>
            {loading && <RefreshCw className="w-3.5 h-3.5 animate-spin text-slate-400" />}
          </div>

          <div className="space-y-2.5 overflow-y-auto pr-1">
            {filteredIncidents.map((inc) => {
              const incId = inc.incident_id || inc.id;
              const isSelected = activeIncId === incId;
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
                      ? "border-red-600 bg-red-50/70 shadow-sm"
                      : "border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[10px] font-mono font-bold text-slate-500">{incId}</span>
                    <PriorityBadge priority={inc.priority} />
                  </div>
                  <p className="text-xs font-bold text-slate-900 line-clamp-2">{inc.title}</p>
                  <div className="flex items-center justify-between gap-1 flex-wrap">
                    <CategoryBadge category={String(inc.category || "accident").toLowerCase()} />
                    <StatusBadge status={String(inc.status).toLowerCase()} />
                  </div>
                  {inc.cluster_id && (
                    <span className="inline-block text-[10px] font-mono text-slate-500">
                      Cluster: {inc.cluster_id}
                      {inc.potential_duplicate_of ? ` • Dup? ${inc.potential_duplicate_of}` : ""}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </aside>

        {/* CENTRE: Interactive Emergency Map */}
        <section className="lg:col-span-6 bg-[#111B36] border border-slate-700 rounded-2xl p-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-slate-300">
            <span className="font-bold text-white">Live Spatial Operations Map</span>
            <div className="flex flex-wrap items-center gap-3">
              <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-red-600 inline-block" /> Incident</span>
              <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-blue-600 inline-block" /> Ambulance</span>
              <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-orange-600 inline-block" /> Fire</span>
              <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-green-600 inline-block" /> Rescue</span>
              <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-purple-600 inline-block" /> Hospital</span>
            </div>
          </div>

          <EmergencyMap
            incidents={filteredIncidents}
            resources={resources}
            recommendations={recommendations}
            heightClass="h-[500px]"
            focusCenter={focusCenter}
            onSelectIncident={onSelectIncident}
          />
        </section>

        {/* RIGHT PANEL: Selected Incident Intelligence & OR-Tools Recommendation */}
        <aside className="lg:col-span-3 bg-white text-slate-900 rounded-2xl shadow-xl border border-slate-200 p-4 space-y-4 max-h-[560px] overflow-y-auto">
          <h2 className="text-sm font-bold flex items-center gap-1.5">
            <Cpu className="w-4 h-4 text-red-600" aria-hidden="true" />
            Incident Intelligence
          </h2>

          {activeIncident ? (
            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-mono font-bold text-slate-500">{activeIncId}</span>
                <PriorityBadge priority={activeIncident.priority} />
              </div>
              <h3 className="font-bold text-sm text-slate-900">{activeIncident.title}</h3>
              <p className="text-slate-700 bg-slate-50 p-2.5 rounded-lg border border-slate-200">
                {activeIncident.description}
              </p>

              <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
                <div className="font-bold text-slate-700">
                  Urgency Score: {activeIncident.urgency_score}/100
                </div>
                <ul className="list-disc list-inside text-[11px] text-slate-600 space-y-0.5">
                  {(activeIncident.urgency_indicators || []).map((ind) => (
                    <li key={ind}>{ind}</li>
                  ))}
                </ul>
              </div>

              {activeIncident.potential_duplicate_of && (
                <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-300 text-amber-900">
                  <strong>Potential Duplicate:</strong> Matches {activeIncident.potential_duplicate_of} (
                  {Math.round((activeIncident.duplicate_similarity || 0) * 100)}% similarity).
                </div>
              )}

              {activeRecommendation ? (
                <div className="p-3 rounded-xl bg-sky-50 border border-sky-300 space-y-2">
                  <div className="font-bold text-sky-950 flex items-center justify-between">
                    <span>OR-Tools Recommendation</span>
                    <span className="font-mono">{activeRecommendation.estimated_travel_time_min} min</span>
                  </div>
                  <p className="font-semibold text-slate-900">{activeRecommendation.resource_name}</p>
                  <p className="text-[11px] text-slate-700">{activeRecommendation.explanation}</p>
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
                      Approve Allocation
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-emerald-700 font-bold">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Approved
                    </span>
                  )}
                </div>
              ) : (
                <div className="p-2.5 rounded-lg bg-slate-100 text-slate-600 text-[11px]">
                  {activeIncident.assigned_resource
                    ? `Assigned to ${activeIncident.assigned_resource}`
                    : "Click 'Run Optimization' to compute OR-Tools recommendation."}
                </div>
              )}

              <button
                type="button"
                onClick={() => onSelectIncident(activeIncident)}
                className="w-full py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs"
              >
                Open Full Incident Modal
              </button>
            </div>
          ) : (
            <p className="text-xs text-slate-500">Select an incident from the queue.</p>
          )}
        </aside>
      </div>

      {/* BOTTOM PANEL: Resource Allocation Table + Reallocation Diff + System Activity Timeline */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white text-slate-900 rounded-2xl shadow-xl border border-slate-200 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold flex items-center gap-2">
              <Truck className="w-4 h-4 text-blue-600" aria-hidden="true" />
              OR-Tools Allocation Recommendations
            </h3>
            <span className="text-xs text-slate-500">
              {optimization?.trigger_reason || "No optimization run yet"}
            </span>
          </div>

          {optimization?.reallocation_changes?.length > 0 && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-xs text-amber-950 space-y-1">
              <div className="font-bold">Dynamic Reallocation Diff:</div>
              {optimization.reallocation_changes.map((chg, idx) => (
                <div key={`${chg.incident_id}-${idx}`}>
                  <span className="font-mono font-bold">{chg.incident_id}</span>: {chg.reason_for_change}
                </div>
              ))}
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 uppercase">
                  <th className="py-2 pr-3">Incident</th>
                  <th className="py-2 pr-3">Recommended Resource</th>
                  <th className="py-2 pr-3">ETA / Dist</th>
                  <th className="py-2 text-right">Approval</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {recommendations.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-6 text-center text-slate-500">
                      Run Optimization to generate constraint-based assignments.
                    </td>
                  </tr>
                ) : (
                  recommendations.map((rec) => (
                    <tr key={rec.assignment_id}>
                      <td className="py-2.5 pr-3">
                        <div className="font-mono font-bold">{rec.incident_id}</div>
                        <div className="text-slate-600 line-clamp-1">{rec.incident_title}</div>
                      </td>
                      <td className="py-2.5 pr-3 font-semibold">
                        {rec.resource_name}
                        <div className="text-[11px] font-normal text-slate-500">{rec.resource_category}</div>
                      </td>
                      <td className="py-2.5 pr-3 font-mono">
                        {rec.estimated_travel_time_min}m ({rec.distance_km} km)
                      </td>
                      <td className="py-2.5 text-right">
                        {rec.approval_status === "APPROVED" ? (
                          <span className="inline-flex items-center gap-1 px-2 py-1 rounded bg-emerald-100 text-emerald-800 font-bold">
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
                            Approve
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white text-slate-900 rounded-2xl shadow-xl border border-slate-200 p-5 space-y-3 max-h-[340px] overflow-y-auto">
          <h3 className="text-base font-bold flex items-center gap-2">
            <Bell className="w-4 h-4 text-red-600" aria-hidden="true" />
            System Activity Timeline
          </h3>
          <div className="space-y-2.5">
            {notifications.map((n) => (
              <div
                key={n.id}
                className="p-3 rounded-xl border border-slate-200 bg-slate-50 text-xs space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-slate-900">{n.title}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                      n.severity === "CRITICAL"
                        ? "bg-red-100 text-red-800"
                        : n.severity === "WARNING"
                        ? "bg-amber-100 text-amber-800"
                        : "bg-sky-100 text-sky-800"
                    }`}
                  >
                    {n.severity}
                  </span>
                </div>
                <p className="text-slate-600">{n.message}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
