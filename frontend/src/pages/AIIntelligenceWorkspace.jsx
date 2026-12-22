import React, { useState } from "react";
import { AlertTriangle, CheckCircle2, Cpu, Eye, ShieldCheck, Sparkles, Truck } from "lucide-react";
import CategoryBadge from "../components/CategoryBadge";
import PriorityBadge from "../components/PriorityBadge";

export default function AIIntelligenceWorkspace({ incidents = [], optimization, onSelectIncident }) {
  const [selectedId, setSelectedId] = useState(null);

  const selected =
    incidents.find((i) => (i.incident_id || i.id) === selectedId) || incidents[0] || null;
  const selectedIncId = selected ? selected.incident_id || selected.id : null;
  const recommendations = optimization?.recommended_assignments || [];
  const rec = recommendations.find((r) => r.incident_id === selectedIncId);
  const ai = selected?.ai_classification;
  const visual = selected?.visual_analysis;

  const confidencePct = Math.round((ai?.confidence || selected?.ai_confidence || 0) * 100);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 animate-page-enter">
      {/* Left: Incident Selector */}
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

      {/* Right: AI Intelligence Workspace */}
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
                  AI-Generated / Citizen Description
                </p>
                <p className="text-sm text-slate-200 leading-relaxed">{selected.description}</p>
              </div>

              {/* Confidence & Urgency Meters */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl bg-white/[0.03] border border-white/[0.07] space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-400">ML Model Confidence</span>
                    <span className="font-extrabold text-blue-400 text-base">{confidencePct}%</span>
                  </div>
                  <div className="h-2.5 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-blue-500 to-cyan-400 rounded-full transition-all duration-500"
                      style={{ width: `${confidencePct}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-slate-400">Model: {ai?.model_version || "TF-IDF + LogReg"}</p>
                </div>

                <div className="p-4 rounded-xl bg-white/[0.03] border border-white/[0.07] space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-400">Explainable Urgency Score</span>
                    <span className="font-extrabold text-red-400 text-base">{selected.urgency_score}/100</span>
                  </div>
                  <div className="h-2.5 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-amber-500 to-red-500 rounded-full transition-all duration-500"
                      style={{ width: `${selected.urgency_score}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-slate-400">
                    {(selected.urgency_indicators || [])[0] || "Standard severity profile"}
                  </p>
                </div>
              </div>

              {/* Class Probabilities */}
              <div className="p-4 rounded-xl bg-white/[0.03] border border-white/[0.07] space-y-2.5">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                  Category Probability Breakdown
                </h4>
                {Object.entries(ai?.probabilities || {}).map(([cat, prob]) => (
                  <div key={cat} className="flex items-center gap-3 text-xs">
                    <span className="w-20 capitalize font-medium text-slate-300">{cat}</span>
                    <div className="flex-1 h-2 bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-blue-500 rounded-full"
                        style={{ width: `${Math.round(prob * 100)}%` }}
                      />
                    </div>
                    <span className="w-10 text-right font-mono text-slate-300">
                      {Math.round(prob * 100)}%
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Visual Objects & Suggested Resource */}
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
                  <p className="text-xs text-slate-400">
                    No photograph attached to this incident. Urgency &amp; category derived from NLP model.
                  </p>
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
                    {selected.assigned_resource
                      ? `Currently assigned to ${selected.assigned_resource}.`
                      : "Run Optimization Engine to compute optimal resource match."}
                  </p>
                )}
              </div>
            </div>
          </>
        ) : (
          <div className="glass-panel rounded-2xl p-8 text-center text-slate-400 text-sm">
            No incidents available for inspection.
          </div>
        )}
      </section>
    </div>
  );
}
