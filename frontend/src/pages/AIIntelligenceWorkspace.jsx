import React, { useEffect, useState } from "react";
import { AlertTriangle, Cpu, Database, Eye, ShieldCheck, Sparkles, TrendingUp, Truck } from "lucide-react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import CategoryBadge from "../components/CategoryBadge";
import PriorityBadge from "../components/PriorityBadge";
import { api } from "../services/api";

export default function AIIntelligenceWorkspace({ incidents = [], optimization, onSelectIncident }) {
  const [subTab, setSubTab] = useState("inspection");
  const [selectedId, setSelectedId] = useState(null);
  const [mlReport, setMlReport] = useState(null);
  const [datasets, setDatasets] = useState([]);
  const [forecast, setForecast] = useState(null);

  useEffect(() => {
    if (subTab === "models" && !mlReport) {
      api.getMlModels().then(setMlReport).catch(() => {});
      api.getMlDatasets().then(setDatasets).catch(() => {});
      api.forecastDemand({ zone_id: 0, day_of_week: 1, rain_flag: 0, baseline_prev_hour: 4.0 }).then(setForecast).catch(() => {});
    }
  }, [subTab, mlReport]);

  const selected =
    incidents.find((i) => (i.incident_id || i.id) === selectedId) || incidents[0] || null;
  const selectedIncId = selected ? selected.incident_id || selected.id : null;
  const recommendations = optimization?.recommended_assignments || [];
  const rec = recommendations.find((r) => r.incident_id === selectedIncId);
  const ai = selected?.ai_classification;
  const visual = selected?.visual_analysis;
  const confidencePct = Math.round((ai?.confidence || selected?.ai_confidence || 0) * 100);

  return (
    <div className="space-y-5 animate-page-enter">
      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setSubTab("inspection")}
          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold ${
            subTab === "inspection" ? "bg-blue-600 text-white" : "bg-white/[0.05] text-slate-300"
          }`}
        >
          <Cpu className="w-3.5 h-3.5" /> Incident AI Inspection
        </button>
        <button
          type="button"
          onClick={() => setSubTab("models")}
          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold ${
            subTab === "models" ? "bg-blue-600 text-white" : "bg-white/[0.05] text-slate-300"
          }`}
        >
          <Database className="w-3.5 h-3.5" /> Model Performance &amp; 20 Datasets
        </button>
      </div>

      {subTab === "inspection" ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <aside className="lg:col-span-4 glass-panel rounded-2xl p-4 flex flex-col max-h-[680px]">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 mb-3 flex items-center gap-2">
              <Cpu className="w-4 h-4 text-blue-400" />
              Select Incident for AI Inspection
            </h3>
            <div className="space-y-2 overflow-y-auto pr-1">
              {incidents.map((inc) => {
                const id = inc.incident_id || inc.id;
                const active = id === selectedIncId;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setSelectedId(id)}
                    className={`w-full text-left p-3 rounded-xl border transition space-y-1.5 ${
                      active
                        ? "bg-blue-600/20 border-blue-500/60"
                        : "bg-white/[0.03] border-white/[0.06] hover:bg-white/[0.06]"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-mono text-slate-400">{id}</span>
                      <PriorityBadge priority={inc.priority} />
                    </div>
                    <p className="text-xs font-bold text-white line-clamp-1">{inc.title}</p>
                    <div className="flex items-center justify-between">
                      <CategoryBadge category={String(inc.category || "accident").toLowerCase()} />
                      <span className="text-[11px] font-mono text-blue-300">
                        {Math.round((inc.ai_confidence || 0) * 100)}% conf.
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </aside>

          <section className="lg:col-span-8 space-y-5">
            {selected ? (
              <>
                <div className="glass-panel rounded-2xl p-6 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-xs font-mono font-bold text-slate-400">{selectedIncId}</span>
                        <PriorityBadge priority={selected.priority} />
                        <CategoryBadge category={String(selected.category || "accident").toLowerCase()} />
                      </div>
                      <h2 className="text-xl font-bold text-white">{selected.title}</h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => onSelectIncident(selected)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/[0.07] hover:bg-white/[0.12] border border-white/[0.1] text-xs font-semibold text-white"
                    >
                      <Eye className="w-3.5 h-3.5" /> Open Full Modal
                    </button>
                  </div>

                  <div className="p-4 rounded-xl bg-white/[0.03] border border-white/[0.07]">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                      Incident Description
                    </p>
                    <p className="text-sm text-slate-200 leading-relaxed">{selected.description}</p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="p-4 rounded-xl bg-white/[0.03] border border-white/[0.07] space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-400">ML Model Confidence</span>
                        <span className="font-extrabold text-blue-400 text-base">{confidencePct}%</span>
                      </div>
                      <div className="h-2.5 rounded-full bg-slate-800 overflow-hidden">
                        <div className="h-full bg-gradient-to-r from-blue-500 to-cyan-400 rounded-full" style={{ width: `${confidencePct}%` }} />
                      </div>
                      <p className="text-[11px] text-slate-400">Model: {ai?.model_version || "TF-IDF + LogReg"}</p>
                    </div>

                    <div className="p-4 rounded-xl bg-white/[0.03] border border-white/[0.07] space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-400">Weighted Urgency Score</span>
                        <span className="font-extrabold text-red-400 text-base">{selected.urgency_score}/100</span>
                      </div>
                      <div className="h-2.5 rounded-full bg-slate-800 overflow-hidden">
                        <div className="h-full bg-gradient-to-r from-amber-500 to-red-500 rounded-full" style={{ width: `${selected.urgency_score}%` }} />
                      </div>
                      <p className="text-[11px] text-slate-400">{(selected.urgency_indicators || [])[0] || "Weighted formula"}</p>
                    </div>
                  </div>

                  {/* Factor Breakdown & Missing Factors */}
                  {(selected.incident_conditions || []).length > 0 && (
                    <div className="p-4 rounded-xl bg-white/[0.03] border border-white/[0.07] space-y-2 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-300 uppercase">Reported Incident Conditions</span>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            selected.conditions_medically_verified
                              ? "bg-emerald-500/20 text-emerald-300"
                              : "bg-amber-500/20 text-amber-300"
                          }`}
                        >
                          {selected.conditions_medically_verified ? "Medically Verified" : "Citizen-Reported (Unverified)"}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {selected.incident_conditions.map((c) => (
                          <span key={c} className="px-2.5 py-1 rounded-full bg-white/[0.06] text-white font-semibold">
                            {c}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {selected.urgency_factors && Object.keys(selected.urgency_factors).length > 0 && (
                    <div className="p-4 rounded-xl bg-white/[0.03] border border-white/[0.07] space-y-2 text-xs">
                      <div className="font-bold text-slate-300 uppercase">Urgency Factor Breakdown</div>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                        {Object.entries(selected.urgency_factors).map(([k, v]) => (
                          <div key={k} className="p-2 rounded bg-white/[0.03] flex justify-between">
                            <span className="text-slate-400 capitalize">{k.replace("_", " ")}</span>
                            <span className="font-mono font-bold text-white">{v}</span>
                          </div>
                        ))}
                      </div>
                      {(selected.missing_factors || []).length > 0 && (
                        <div className="text-[11px] text-amber-300 pt-1">
                          Unavailable factors (not invented): {selected.missing_factors.join(" | ")}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  <div className="glass-panel rounded-2xl p-5 space-y-3">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-amber-400" />
                      Detected Visual Objects &amp; Cues
                    </h4>
                    {visual ? (
                      <div className="space-y-2 text-xs">
                        <ul className="list-disc list-inside text-slate-200 space-y-1">
                          {(visual.visible_indicators || []).map((ind) => (
                            <li key={ind}>{ind}</li>
                          ))}
                        </ul>
                        <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-200 flex items-start gap-2">
                          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                          <span>Human Verification Required: {visual.uncertainty_note}</span>
                        </div>
                      </div>
                    ) : (
                      <p className="text-xs text-slate-400">No photograph attached to this incident.</p>
                    )}
                  </div>

                  <div className="glass-panel rounded-2xl p-5 space-y-3">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-2">
                      <Truck className="w-4 h-4 text-emerald-400" />
                      Recommended Response &amp; Resource
                    </h4>
                    {rec ? (
                      <div className="space-y-2 text-xs">
                        <div className="text-sm font-bold text-white">{rec.resource_name}</div>
                        <div className="text-blue-300 font-mono">
                          {rec.resource_category} • {rec.estimated_travel_time_min} min ETA ({rec.distance_km} km)
                        </div>
                        <p className="text-slate-300">{rec.explanation}</p>
                        <div className="inline-flex items-center gap-1.5 text-emerald-400 font-semibold">
                          <ShieldCheck className="w-4 h-4" />
                          Status: {rec.approval_status}
                        </div>
                      </div>
                    ) : (
                      <p className="text-xs text-slate-400">
                        {selected.assigned_resource ? `Assigned to ${selected.assigned_resource}.` : "Run Optimization Engine to compute optimal resource match."}
                      </p>
                    )}
                  </div>
                </div>
              </>
            ) : (
              <div className="glass-panel rounded-2xl p-8 text-center text-slate-400 text-sm">No incidents available.</div>
            )}
          </section>
        </div>
      ) : (
        <div className="space-y-5">
          {/* 5 Trained Models Evaluation Report */}
          <div className="glass-panel rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-bold text-white">Trained ML Models Evaluation Report (5 Models)</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5 text-xs">
              {(mlReport?.models || []).map((m) => (
                <div key={m.model_id} className="glass-card rounded-xl p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-blue-400">{m.model_id}</span>
                    <span className="font-mono text-slate-400">{m.dataset_id} ({m.dataset_records} rows)</span>
                  </div>
                  <div className="font-bold text-white text-sm">{m.task}</div>
                  <div className="text-slate-300">Selected: <strong>{m.selected_model}</strong></div>
                  <div className="p-2 rounded bg-white/[0.03] font-mono text-[11px] text-emerald-300 space-y-0.5">
                    {Object.entries(m.metrics || {})
                      .filter(([k]) => k !== "confusion_matrix")
                      .map(([k, v]) => (
                        <div key={k} className="flex justify-between">
                          <span>{k}:</span>
                          <span>{String(v)}</span>
                        </div>
                      ))}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* 24h Demand Forecast Chart (Model D) */}
          {forecast && (
            <div className="glass-panel rounded-2xl p-5 space-y-2">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-sky-400" />
                  24-Hour Emergency Demand Forecast (Model D)
                </h3>
                <span className="text-[11px] text-amber-300">{forecast.disclaimer}</span>
              </div>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={forecast.hourly_forecast}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="hour" tick={{ fill: "#94a3b8", fontSize: 10 }} />
                    <YAxis tick={{ fill: "#94a3b8", fontSize: 10 }} />
                    <Tooltip />
                    <Area type="monotone" dataKey="predicted_incidents" stroke="#38bdf8" fill="#38bdf833" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {/* 20-Dataset Manifest Table */}
          <div className="glass-panel rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-bold text-white">20-Dataset Manifest &amp; Training Status</h3>
            <div className="overflow-x-auto max-h-96">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-white/[0.08] text-slate-400 uppercase">
                    <th className="py-2 pr-3">ID</th>
                    <th className="py-2 pr-3">Dataset Name</th>
                    <th className="py-2 pr-3">License</th>
                    <th className="py-2 pr-3">Availability</th>
                    <th className="py-2 pr-3">Training Status</th>
                    <th className="py-2">Intended Model</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {datasets.map((ds) => (
                    <tr key={ds.dataset_id} className="hover:bg-white/[0.03]">
                      <td className="py-2 pr-3 font-mono font-bold text-blue-400">{ds.dataset_id}</td>
                      <td className="py-2 pr-3 text-white font-medium">{ds.dataset_name}</td>
                      <td className="py-2 pr-3 text-slate-300">{ds.license}</td>
                      <td className="py-2 pr-3">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${ds.availability_status === "LOCAL_INCLUDED" ? "bg-emerald-500/20 text-emerald-300" : "bg-slate-800 text-slate-300"}`}>
                          {ds.availability_status}
                        </span>
                      </td>
                      <td className="py-2 pr-3 font-mono text-[11px] text-slate-300">{ds.training_status}</td>
                      <td className="py-2 text-slate-400">{ds.intended_model}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
