import React, { useState } from "react";
import { ArrowRight, CheckCircle2, Play, RefreshCw, Sparkles, Truck } from "lucide-react";
import CategoryBadge from "../components/CategoryBadge";
import { useAuth } from "../context/AuthContext";

export default function OptimizationWorkspace({
  resources = [],
  optimization,
  onRunOptimization,
  onApproveAssignment,
  onRequireAuth,
}) {
  const { user } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const canOperate = Boolean(user && (user.role === "responder" || user.role === "admin"));

  const recommendations = optimization?.recommended_assignments || [];
  const unassigned = optimization?.unassigned_incidents || [];
  const changes = optimization?.reallocation_changes || [];
  const availableCount = resources.filter((r) => r.availability === "AVAILABLE").length;

  const exec = async (fn) => {
    if (!canOperate) {
      onRequireAuth();
      return;
    }
    setError("");
    setBusy(true);
    try {
      await fn();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5 animate-page-enter">
      {/* Header & Controls */}
      <div className="glass-panel rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-blue-400" />
            Google OR-Tools Constraint Optimization Engine
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            {optimization?.methodology || "Multi-objective CBC Mixed-Integer Linear Program minimizing priority-weighted response times."}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            disabled={busy}
            onClick={() => exec(() => onRunOptimization("Optimization workspace run"))}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold shadow"
          >
            <Play className="w-3.5 h-3.5" /> Run Optimization
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => exec(() => onRunOptimization("Recalculated by operator"))}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Recalculate
          </button>
        </div>
      </div>

      {error && (
        <div role="alert" className="p-3 rounded-xl bg-red-950/80 border border-red-700 text-xs text-red-200">
          {error}
        </div>
      )}

      {/* Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3.5">
        <div className="glass-card rounded-2xl p-4">
          <span className="text-[11px] uppercase text-slate-400 font-semibold">Optimization Score</span>
          <div className="text-2xl font-extrabold text-emerald-400 mt-1">
            {optimization?.optimization_score ?? 0}/100
          </div>
        </div>
        <div className="glass-card rounded-2xl p-4">
          <span className="text-[11px] uppercase text-slate-400 font-semibold">Available Resources</span>
          <div className="text-2xl font-extrabold text-white mt-1">{availableCount}</div>
        </div>
        <div className="glass-card rounded-2xl p-4">
          <span className="text-[11px] uppercase text-slate-400 font-semibold">Recommended</span>
          <div className="text-2xl font-extrabold text-blue-400 mt-1">{recommendations.length}</div>
        </div>
        <div className="glass-card rounded-2xl p-4">
          <span className="text-[11px] uppercase text-slate-400 font-semibold">Unassigned</span>
          <div className="text-2xl font-extrabold text-amber-400 mt-1">{unassigned.length}</div>
        </div>
        <div className="glass-card rounded-2xl p-4">
          <span className="text-[11px] uppercase text-slate-400 font-semibold">Avg Response ETA</span>
          <div className="text-2xl font-extrabold text-sky-300 mt-1">
            {optimization?.avg_estimated_response_time_min ?? 0}m
          </div>
        </div>
      </div>

      {/* Recommendations Table */}
      <div className="glass-panel rounded-2xl p-5 space-y-3">
        <h3 className="text-sm font-bold text-white flex items-center gap-2">
          <Truck className="w-4 h-4 text-blue-400" />
          Recommended Resource Allocations (Human Approval Required)
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-white/[0.08] text-slate-400 uppercase">
                <th className="py-2.5 pr-3">Incident ID</th>
                <th className="py-2.5 pr-3">Category</th>
                <th className="py-2.5 pr-3">Recommended Resource</th>
                <th className="py-2.5 pr-3">ETA / Distance</th>
                <th className="py-2.5 pr-3">Explanation</th>
                <th className="py-2.5 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {recommendations.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400">
                    Click <strong>Run Optimization</strong> to compute OR-Tools assignments.
                  </td>
                </tr>
              ) : (
                recommendations.map((rec) => (
                  <tr key={rec.assignment_id} className="hover:bg-white/[0.03]">
                    <td className="py-3 pr-3 font-mono font-bold text-white">{rec.incident_id}</td>
                    <td className="py-3 pr-3">
                      <CategoryBadge category={String(rec.incident_category).toLowerCase()} />
                    </td>
                    <td className="py-3 pr-3">
                      <div className="font-semibold text-white">{rec.resource_name}</div>
                      <div className="text-[11px] text-slate-400">{rec.resource_category}</div>
                    </td>
                    <td className="py-3 pr-3 font-mono text-sky-300">
                      {rec.estimated_travel_time_min}m ({rec.distance_km} km)
                    </td>
                    <td className="py-3 pr-3 text-slate-300 max-w-xs">{rec.explanation}</td>
                    <td className="py-3 text-right">
                      {rec.approval_status === "APPROVED" ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/20 text-emerald-300 font-bold">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Approved
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => exec(() => onApproveAssignment(rec.assignment_id))}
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

      {/* Before-and-After Reallocation & Unassigned */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="glass-panel rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-bold text-white">Before-and-After Reallocation Diff</h3>
          {changes.length > 0 ? (
            <div className="space-y-2.5">
              {changes.map((chg, idx) => (
                <div key={`${chg.incident_id}-${idx}`} className="p-3 rounded-xl bg-white/[0.03] border border-amber-500/30 text-xs space-y-1.5">
                  <div className="font-mono font-bold text-white">{chg.incident_id}</div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="px-2 py-1 rounded bg-slate-800 text-slate-300 font-mono">
                      Prev: {chg.previous_resource_id || "None"}
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 text-amber-400" />
                    <span className="px-2 py-1 rounded bg-blue-500/20 text-blue-300 font-mono">
                      New: {chg.new_resource_id || "Unassigned"}
                    </span>
                  </div>
                  <p className="text-slate-400">{chg.reason_for_change}</p>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-400">No reallocation changes in latest run.</p>
          )}
        </div>

        <div className="glass-panel rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-bold text-white">Unassigned Incidents ({unassigned.length})</h3>
          {unassigned.length > 0 ? (
            <div className="space-y-2">
              {unassigned.map((u) => (
                <div key={u.incident_id} className="p-3 rounded-xl bg-white/[0.03] border border-red-500/30 text-xs space-y-1">
                  <div className="font-mono font-bold text-red-300">{u.incident_id} • {u.priority}</div>
                  <div className="font-semibold text-white">{u.title}</div>
                  <p className="text-slate-400">{u.reason}</p>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-emerald-400">All active incidents have feasible resource coverage.</p>
          )}
        </div>
      </div>
    </div>
  );
}
