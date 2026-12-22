import React, { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Copy, GitMerge, RefreshCw, Split } from "lucide-react";
import CategoryBadge from "../components/CategoryBadge";
import PriorityBadge from "../components/PriorityBadge";
import { useAuth } from "../context/AuthContext";
import { api } from "../services/api";

export default function DuplicateDetectionPage({ incidents = [], onIncidentUpdated, onRequireAuth }) {
  const { user } = useAuth();
  const [duplicates, setDuplicates] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const canOperate = Boolean(user && (user.role === "responder" || user.role === "admin"));

  const loadDuplicates = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await api.listDuplicates();
      setDuplicates(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDuplicates();
  }, [loadDuplicates, incidents.length]);

  const handleAction = async (incidentId, action) => {
    if (!canOperate) {
      onRequireAuth();
      return;
    }
    setError("");
    try {
      await api.resolveDuplicate(incidentId, action);
      await loadDuplicates();
      if (onIncidentUpdated) onIncidentUpdated();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="space-y-5 animate-page-enter">
      <div className="glass-panel rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <Copy className="w-5 h-5 text-amber-400" />
            Duplicate Emergency Detection (Haversine + TF-IDF Cosine Similarity)
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Incidents are never automatically deleted or merged. Operators review flagged duplicates with full audit history.
          </p>
        </div>
        <button
          type="button"
          onClick={loadDuplicates}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] text-xs font-semibold text-white"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh
        </button>
      </div>

      {error && <div role="alert" className="p-3 rounded-xl bg-red-950/80 border border-red-700 text-xs text-red-200">{error}</div>}

      {duplicates.length === 0 ? (
        <div className="glass-panel rounded-2xl p-8 text-center text-xs text-slate-400">
          No potential duplicate incidents are currently flagged. Submit two similar incidents within 1 km to test live duplicate detection.
        </div>
      ) : (
        <div className="space-y-4">
          {duplicates.map((inc) => {
            const incId = inc.incident_id || inc.id;
            const simPct = Math.round((inc.duplicate_similarity || 0) * 100);
            return (
              <div key={incId} className="glass-panel rounded-2xl p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-xs text-slate-400">{incId}</span>
                    <PriorityBadge priority={inc.priority} />
                    <CategoryBadge category={String(inc.category || "accident").toLowerCase()} />
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-1 rounded-lg bg-amber-500/20 border border-amber-500/40 text-amber-300 text-xs font-bold">
                      {simPct}% Similarity to {inc.potential_duplicate_of}
                    </span>
                    {inc.duplicate_status && (
                      <span className="px-2 py-1 rounded bg-white/[0.06] text-[11px] font-mono text-slate-300">
                        {inc.duplicate_status}
                      </span>
                    )}
                  </div>
                </div>

                <h3 className="text-sm font-bold text-white">{inc.title}</h3>
                <p className="text-xs text-slate-300 bg-white/[0.03] p-3 rounded-xl border border-white/[0.06]">
                  {inc.description}
                </p>

                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => handleAction(incId, "confirm_duplicate")}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> Confirm Duplicate
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAction(incId, "keep_separate")}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold"
                  >
                    <Split className="w-3.5 h-3.5" /> Keep Separate
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAction(incId, "merge_reports")}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold"
                  >
                    <GitMerge className="w-3.5 h-3.5" /> Merge Reports
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
