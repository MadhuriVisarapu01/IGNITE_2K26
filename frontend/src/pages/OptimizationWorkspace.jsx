import React, { useCallback, useEffect, useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  Layers,
  Play,
  RefreshCw,
  RotateCcw,
  Sliders,
  Sparkles,
  Truck,
  XCircle,
} from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import CategoryBadge from "../components/CategoryBadge";
import PriorityBadge from "../components/PriorityBadge";
import { useAuth } from "../context/AuthContext";
import { api } from "../services/api";

const FACTOR_LABELS = {
  severity: "Severity",
  people_affected: "People Affected",
  time_sensitivity: "Time Sensitivity",
  risk_level: "Risk Level",
  incident_category: "Incident Category",
  location_accessibility: "Location Accessibility",
};

export default function OptimizationWorkspace({
  incidents = [],
  resources = [],
  optimization,
  onRunOptimization,
  onApproveAssignment,
  onRequireAuth,
  onDataChanged,
}) {
  const { user } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [selectedExplain, setSelectedExplain] = useState(null);
  const [overrideTarget, setOverrideTarget] = useState({});

  // Urgency Weights State
  const [weights, setWeights] = useState({
    severity: 0.3,
    people_affected: 0.2,
    time_sensitivity: 0.2,
    risk_level: 0.15,
    incident_category: 0.1,
    location_accessibility: 0.05,
  });
  const [weightVersion, setWeightVersion] = useState(0);
  const [rankingDiff, setRankingDiff] = useState(null);
  const [weightMsg, setWeightMsg] = useState("");

  const canOperate = Boolean(user && (user.role === "responder" || user.role === "admin"));
  const recommendations = optimization?.recommended_assignments || [];
  const unassigned = optimization?.unassigned_incidents || [];
  const changes = optimization?.reallocation_changes || [];
  const availableResources = resources.filter((r) => r.availability === "AVAILABLE");

  const loadWeights = useCallback(async () => {
    try {
      const res = await api.getUrgencyWeights();
      setWeights(res.active_weights);
      setWeightVersion(res.version);
    } catch {
      // Ignore initial load error
    }
  }, []);

  useEffect(() => {
    loadWeights();
  }, [loadWeights]);

  const exec = async (fn) => {
    if (!canOperate) {
      onRequireAuth();
      return;
    }
    setError("");
    setBusy(true);
    try {
      await fn();
      if (onDataChanged) await onDataChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const totalPct = Math.round(Object.values(weights).reduce((a, b) => a + b, 0) * 100);

  const handleSaveWeights = () =>
    exec(async () => {
      const res = await api.updateUrgencyWeights(weights);
      setWeightVersion(res.config.version);
      setRankingDiff({ before: res.before_rankings, after: res.after_rankings });
      setWeightMsg(`Saved configuration v${res.config.version} and recalculated rankings.`);
    });

  const handleRestoreWeights = () =>
    exec(async () => {
      const res = await api.restoreUrgencyWeights();
      setWeights(res.config.weights);
      setWeightVersion(res.config.version);
      setRankingDiff({ before: res.before_rankings, after: res.after_rankings });
      setWeightMsg(`Restored defaults (v${res.config.version}) and recalculated rankings.`);
    });

  return (
    <div className="space-y-5 animate-page-enter">
      {/* Header & Controls */}
      <div className="glass-panel rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-blue-400" />
            Google OR-Tools Constraint Optimization &amp; Explainability
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            {optimization?.methodology || "Multi-objective CBC Mixed-Integer Linear Program minimizing priority-weighted response times."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => exec(() => api.runMultiAccidentScenario())}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shadow"
          >
            <Layers className="w-3.5 h-3.5" /> Simulate 4 Accidents / 3 Ambulances
          </button>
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
      <div className="grid grid-cols-2 sm:grid-cols-6 gap-3">
        <div className="glass-card rounded-2xl p-4">
          <span className="text-[11px] uppercase text-slate-400 font-semibold">Active Incidents</span>
          <div className="text-2xl font-extrabold text-white mt-1">
            {incidents.filter((i) => !["RESOLVED", "CLOSED"].includes(String(i.status).toUpperCase())).length}
          </div>
        </div>
        <div className="glass-card rounded-2xl p-4">
          <span className="text-[11px] uppercase text-slate-400 font-semibold">Total People Affected</span>
          <div className="text-2xl font-extrabold text-amber-400 mt-1">
            {incidents
              .filter((i) => !["RESOLVED", "CLOSED"].includes(String(i.status).toUpperCase()))
              .reduce((sum, i) => sum + Number(i.people_affected || 1), 0)}
          </div>
        </div>
        <div className="glass-card rounded-2xl p-4">
          <span className="text-[11px] uppercase text-slate-400 font-semibold">Available Units</span>
          <div className="text-2xl font-extrabold text-emerald-400 mt-1">{availableResources.length}</div>
        </div>
        <div className="glass-card rounded-2xl p-4">
          <span className="text-[11px] uppercase text-slate-400 font-semibold">Recommended</span>
          <div className="text-2xl font-extrabold text-blue-400 mt-1">{recommendations.length}</div>
        </div>
        <div className="glass-card rounded-2xl p-4">
          <span className="text-[11px] uppercase text-slate-400 font-semibold">Waiting / Unassigned</span>
          <div className="text-2xl font-extrabold text-red-400 mt-1">{unassigned.length}</div>
        </div>
        <div className="glass-card rounded-2xl p-4">
          <span className="text-[11px] uppercase text-slate-400 font-semibold">Avg Est. ETA</span>
          <div className="text-2xl font-extrabold text-sky-300 mt-1">
            {optimization?.avg_estimated_response_time_min ?? 0}m
          </div>
        </div>
      </div>

      {/* Multi-Incident Priority Table & Priority Visualization */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 glass-panel rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-bold text-white">Incident Priority Table (Live Calculated Rankings)</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-white/[0.08] text-slate-400 uppercase">
                  <th className="py-2 pr-2">Incident ID</th>
                  <th className="py-2 pr-2">Location</th>
                  <th className="py-2 pr-2">People</th>
                  <th className="py-2 pr-2">Critical?</th>
                  <th className="py-2 pr-2">Score / Priority</th>
                  <th className="py-2 text-right">Allocation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {incidents
                  .filter((i) => !["RESOLVED", "CLOSED"].includes(String(i.status).toUpperCase()))
                  .sort((a, b) => (b.urgency_score || 0) - (a.urgency_score || 0))
                  .map((inc) => {
                    const incId = inc.incident_id || inc.id;
                    const recMatch = recommendations.find((r) => r.incident_id === incId);
                    const allocStatus = inc.assigned_resource
                      ? `Assigned (${inc.assigned_resource})`
                      : recMatch
                      ? `Recommended (${recMatch.resource_id})`
                      : "Waiting";
                    return (
                      <tr key={incId} className="hover:bg-white/[0.03]">
                        <td className="py-2.5 pr-2 font-mono font-bold text-white">{incId}</td>
                        <td className="py-2.5 pr-2 text-slate-300">
                          <div className="line-clamp-1">{inc.location_address || inc.title}</div>
                          {(inc.incident_conditions || []).length > 0 && (
                            <div className="flex flex-wrap items-center gap-1 mt-1">
                              {inc.incident_conditions.map((c) => (
                                <span
                                  key={c}
                                  className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                                    inc.conditions_medically_verified
                                      ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
                                      : "bg-amber-500/20 text-amber-300 border border-amber-500/30"
                                  }`}
                                >
                                  {c}
                                </span>
                              ))}
                              <button
                                type="button"
                                disabled={!canOperate || busy}
                                onClick={() =>
                                  exec(() =>
                                    api.editIncident(incId, {
                                      conditions_medically_verified: !inc.conditions_medically_verified,
                                    })
                                  )
                                }
                                className="text-[10px] underline text-blue-400 hover:text-blue-300"
                              >
                                {inc.conditions_medically_verified ? "Medically Verified" : "Citizen-Reported (Verify)"}
                              </button>
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 pr-2">
                          <input
                            type="number"
                            min={1}
                            disabled={!canOperate || busy}
                            aria-label={`People affected for ${incId}`}
                            defaultValue={inc.people_affected || 1}
                            onBlur={(e) => {
                              const val = Number(e.target.value);
                              if (val >= 1 && val !== (inc.people_affected || 1)) {
                                exec(() => api.editIncident(incId, { people_affected: val }));
                              }
                            }}
                            className="w-14 rounded bg-[#0B1426] border border-white/[0.1] px-2 py-1 text-xs font-mono text-white"
                          />
                        </td>
                        <td className="py-2.5 pr-2">
                          <input
                            type="checkbox"
                            disabled={!canOperate || busy}
                            aria-label={`Verified critical medical condition for ${incId}`}
                            checked={Boolean(inc.verified_critical_condition)}
                            onChange={(e) =>
                              exec(() =>
                                api.editIncident(incId, { verified_critical_condition: e.target.checked })
                              )
                            }
                          />
                        </td>
                        <td className="py-2.5 pr-2">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono font-bold text-white">{inc.urgency_score}</span>
                            <PriorityBadge priority={inc.priority} />
                          </div>
                        </td>
                        <td className="py-2.5 text-right font-mono text-[11px] text-sky-300">
                          {allocStatus}
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-5 glass-panel rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-bold text-white">Urgency Score &amp; People Affected</h3>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={incidents
                  .filter((i) => !["RESOLVED", "CLOSED"].includes(String(i.status).toUpperCase()))
                  .map((i) => ({
                    id: (i.incident_id || i.id).slice(-6),
                    urgency: i.urgency_score || 0,
                    people: (i.people_affected || 1) * 10,
                  }))}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="id" tick={{ fill: "#94a3b8", fontSize: 10 }} />
                <YAxis tick={{ fill: "#94a3b8", fontSize: 10 }} />
                <Tooltip />
                <Bar dataKey="urgency" name="Urgency Score" fill="#ef4444" radius={[4, 4, 0, 0]} />
                <Bar dataKey="people" name="People (×10)" fill="#3b82f6" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Ambulance & Resource Allocation Panel */}
      <div className="glass-panel rounded-2xl p-5 space-y-3">
        <h3 className="text-sm font-bold text-white">Ambulance &amp; Resource Allocation Panel</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-white/[0.08] text-slate-400 uppercase">
                <th className="py-2 pr-3">Unit ID</th>
                <th className="py-2 pr-3">Category</th>
                <th className="py-2 pr-3">Availability</th>
                <th className="py-2 pr-3">Patient Cap</th>
                <th className="py-2 pr-3">Assigned / Recommended Incident</th>
                <th className="py-2">Est. ETA</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {resources.map((res) => {
                const recForRes = recommendations.find((r) => r.resource_id === res.resource_id);
                return (
                  <tr key={res.resource_id} className="hover:bg-white/[0.03]">
                    <td className="py-2.5 pr-3 font-mono font-bold text-white">
                      {res.resource_id}
                      <span className="block font-sans font-normal text-slate-400">{res.name}</span>
                    </td>
                    <td className="py-2.5 pr-3 text-slate-300">{res.category}</td>
                    <td className="py-2.5 pr-3">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${res.availability === "AVAILABLE" ? "bg-emerald-500/20 text-emerald-300" : "bg-amber-500/20 text-amber-300"}`}>
                        {res.availability}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-white">{res.patient_capacity || 4}</td>
                    <td className="py-2.5 pr-3 font-mono text-sky-300">
                      {res.current_assignment || (recForRes ? `${recForRes.incident_id} (Recommended)` : "—")}
                    </td>
                    <td className="py-2.5 font-mono text-slate-300">
                      {recForRes ? `${recForRes.estimated_travel_time_min} min` : "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Recommendations Table with Operator Approve / Reject / Override */}
      <div className="glass-panel rounded-2xl p-5 space-y-3">
        <h3 className="text-sm font-bold text-white flex items-center gap-2">
          <Truck className="w-4 h-4 text-blue-400" />
          Recommended Resource Allocations (Human Approval Required)
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-white/[0.08] text-slate-400 uppercase">
                <th className="py-2.5 pr-3">Incident</th>
                <th className="py-2.5 pr-3">Category</th>
                <th className="py-2.5 pr-3">Recommended Resource</th>
                <th className="py-2.5 pr-3">ETA / Dist</th>
                <th className="py-2.5 pr-3">Explain &amp; Override</th>
                <th className="py-2.5 text-right">Operator Decision</th>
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
                    <td className="py-3 pr-3 font-mono font-bold text-white">
                      {rec.incident_id}
                      <span className="block font-sans font-normal text-slate-400">{rec.incident_priority}</span>
                    </td>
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
                    <td className="py-3 pr-3 space-y-1.5">
                      <button
                        type="button"
                        onClick={() => setSelectedExplain(rec)}
                        className="text-blue-400 hover:underline font-semibold block"
                      >
                        View Explanation
                      </button>
                      {rec.approval_status === "PENDING_APPROVAL" && (
                        <div className="flex items-center gap-1">
                          <select
                            aria-label={`Manual override resource for ${rec.incident_id}`}
                            value={overrideTarget[rec.incident_id] || ""}
                            onChange={(e) =>
                              setOverrideTarget((p) => ({ ...p, [rec.incident_id]: e.target.value }))
                            }
                            className="rounded bg-[#0B1426] border border-white/[0.1] px-1.5 py-1 text-[11px] text-white"
                          >
                            <option value="">Manual override...</option>
                            {availableResources.map((ar) => (
                              <option key={ar.resource_id} value={ar.resource_id}>
                                {ar.resource_id} ({ar.category})
                              </option>
                            ))}
                          </select>
                          {overrideTarget[rec.incident_id] && (
                            <button
                              type="button"
                              onClick={() =>
                                exec(() =>
                                  api.overrideAssignment(
                                    rec.incident_id,
                                    overrideTarget[rec.incident_id],
                                    "Manual operator selection"
                                  )
                                )
                              }
                              className="px-2 py-1 rounded bg-amber-600 text-white font-bold text-[10px]"
                            >
                              Assign
                            </button>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="py-3 text-right space-x-1.5 whitespace-nowrap">
                      {rec.approval_status === "APPROVED" ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/20 text-emerald-300 font-bold">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Approved
                        </span>
                      ) : rec.approval_status === "REJECTED" ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-500/20 text-red-300 font-bold">
                          <XCircle className="w-3.5 h-3.5" /> Rejected
                        </span>
                      ) : (
                        <>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => exec(() => onApproveAssignment(rec.assignment_id))}
                            className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              exec(() => api.rejectAssignment(rec.assignment_id, "Rejected by operator"))
                            }
                            className="px-2.5 py-1.5 rounded-lg bg-red-600/80 hover:bg-red-700 text-white font-bold"
                          >
                            Reject
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Allocation Explanation Panel */}
      {selectedExplain && (
        <div className="glass-panel rounded-2xl p-5 space-y-3 border border-blue-500/40">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-white">
              Allocation Explanation: {selectedExplain.incident_id} → {selectedExplain.resource_name}
            </h3>
            <button type="button" onClick={() => setSelectedExplain(null)} className="text-xs text-slate-400 hover:text-white">
              Close
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="p-3 rounded-xl bg-white/[0.03] border border-white/[0.07] space-y-1.5">
              <div className="font-bold text-emerald-300">Why Selected</div>
              <p className="text-slate-200">{selectedExplain.explanation_details?.why_selected || selectedExplain.explanation}</p>
              <div className="text-slate-400">{selectedExplain.explanation_details?.capability_match}</div>
              <div className="text-slate-400">{selectedExplain.explanation_details?.urgency_contribution}</div>
              <div className="text-amber-300/90 italic">{selectedExplain.explanation_details?.routing_note}</div>
            </div>
            <div className="p-3 rounded-xl bg-white/[0.03] border border-white/[0.07] space-y-1.5">
              <div className="font-bold text-amber-300">Why Alternatives Not Selected</div>
              <ul className="list-disc list-inside text-slate-300 space-y-0.5">
                {(selectedExplain.explanation_details?.why_alternatives_not_selected || []).map((a) => (
                  <li key={a}>{a}</li>
                ))}
              </ul>
              <div className="font-bold text-blue-300 pt-1">Constraints Applied</div>
              <ul className="list-disc list-inside text-slate-400 space-y-0.5">
                {(selectedExplain.explanation_details?.constraints_applied || []).map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* Adjustable Urgency Scoring Weights Panel */}
      <div className="glass-panel rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Sliders className="w-4 h-4 text-blue-400" />
              Adjustable Urgency Scoring Weights (Config v{weightVersion})
            </h3>
            <p className="text-xs text-slate-400">
              Urgency Score = Sum(Factor Score × Weight). Weights must sum to 100% (Current: <strong className={totalPct === 100 ? "text-emerald-400" : "text-red-400"}>{totalPct}%</strong>).
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" disabled={busy} onClick={handleRestoreWeights} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white/[0.06] text-xs font-semibold text-slate-200">
              <RotateCcw className="w-3.5 h-3.5" /> Restore Defaults
            </button>
            <button type="button" disabled={busy || totalPct !== 100} onClick={handleSaveWeights} className="px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-bold">
              Save Configuration &amp; Recalculate
            </button>
          </div>
        </div>

        {weightMsg && <div className="p-2.5 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-xs text-emerald-300">{weightMsg}</div>}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {Object.entries(FACTOR_LABELS).map(([key, label]) => (
            <div key={key} className="p-3 rounded-xl bg-white/[0.03] border border-white/[0.07] space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-200">{label}</span>
                <span className="font-mono font-bold text-blue-400">{Math.round((weights[key] || 0) * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={60}
                step={5}
                aria-label={`${label} weight percentage`}
                value={Math.round((weights[key] || 0) * 100)}
                onChange={(e) =>
                  setWeights((prev) => ({ ...prev, [key]: Number(e.target.value) / 100 }))
                }
                className="w-full accent-blue-500"
              />
            </div>
          ))}
        </div>

        {rankingDiff && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs pt-2">
            <div className="p-3 rounded-xl bg-white/[0.02] border border-white/[0.06]">
              <div className="font-bold text-slate-400 mb-1.5">Before Weight Adjustment</div>
              {rankingDiff.before.slice(0, 5).map((r) => (
                <div key={r.incident_id} className="flex justify-between py-0.5 text-slate-300">
                  <span>{r.incident_id}</span>
                  <span className="font-mono">{r.urgency_score} ({r.priority})</span>
                </div>
              ))}
            </div>
            <div className="p-3 rounded-xl bg-blue-950/30 border border-blue-500/30">
              <div className="font-bold text-blue-300 mb-1.5">After Weight Adjustment</div>
              {rankingDiff.after.slice(0, 5).map((r) => (
                <div key={r.incident_id} className="flex justify-between py-0.5 text-white font-semibold">
                  <span>{r.incident_id}</span>
                  <span className="font-mono text-emerald-300">{r.urgency_score} ({r.priority})</span>
                </div>
              ))}
            </div>
          </div>
        )}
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
