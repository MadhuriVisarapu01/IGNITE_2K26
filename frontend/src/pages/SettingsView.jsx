import React from "react";
import { Cpu, Database, RotateCcw, ShieldCheck } from "lucide-react";
import { useAuth } from "../context/AuthContext";

export default function SettingsView({ systemHealth, connectionStatus, onResetSimulation, onRequireAuth }) {
  const { user } = useAuth();
  const canOperate = Boolean(user && (user.role === "responder" || user.role === "admin"));

  return (
    <div className="space-y-5 animate-page-enter max-w-4xl">
      <div className="glass-panel rounded-2xl p-6 space-y-4">
        <h2 className="text-lg font-bold text-white flex items-center gap-2">
          <Database className="w-5 h-5 text-blue-400" />
          System &amp; Integration Status
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div className="p-4 rounded-xl bg-white/[0.03] border border-white/[0.07] space-y-1">
            <span className="text-slate-400 uppercase font-semibold">Storage Mode</span>
            <div className="text-sm font-bold text-white">{systemHealth?.storage_mode || "local_dev_fallback"}</div>
            <p className="text-slate-400">
              Automatically uses Firebase Firestore when service account credentials are set in backend/.env.
            </p>
          </div>
          <div className="p-4 rounded-xl bg-white/[0.03] border border-white/[0.07] space-y-1">
            <span className="text-slate-400 uppercase font-semibold">Live Sync Channel</span>
            <div className="text-sm font-bold text-emerald-400">{connectionStatus}</div>
            <p className="text-slate-400">
              Uses Firestore onSnapshot + RTDB onValue when configured, with FastAPI SSE live stream.
            </p>
          </div>
        </div>
      </div>

      <div className="glass-panel rounded-2xl p-6 space-y-3">
        <h3 className="text-base font-bold text-white flex items-center gap-2">
          <Cpu className="w-5 h-5 text-emerald-400" />
          Machine Learning Classifier Metrics
        </h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="p-3 rounded-xl bg-white/[0.03] border border-white/[0.07]">
            <span className="text-slate-400 block">Algorithm</span>
            <strong className="text-white">{systemHealth?.ai_metrics?.model_type || "TF-IDF + LogReg"}</strong>
          </div>
          <div className="p-3 rounded-xl bg-white/[0.03] border border-white/[0.07]">
            <span className="text-slate-400 block">Holdout Accuracy</span>
            <strong className="text-emerald-400">
              {systemHealth?.ai_metrics?.holdout_accuracy ? `${Math.round(systemHealth.ai_metrics.holdout_accuracy * 100)}%` : "89%"}
            </strong>
          </div>
          <div className="p-3 rounded-xl bg-white/[0.03] border border-white/[0.07]">
            <span className="text-slate-400 block">5-Fold CV</span>
            <strong className="text-blue-400">
              {systemHealth?.ai_metrics?.cv_mean_accuracy ? `${Math.round(systemHealth.ai_metrics.cv_mean_accuracy * 100)}%` : "81%"}
            </strong>
          </div>
          <div className="p-3 rounded-xl bg-white/[0.03] border border-white/[0.07]">
            <span className="text-slate-400 block">Training Samples</span>
            <strong className="text-white">{systemHealth?.ai_metrics?.dataset_size || 140}</strong>
          </div>
        </div>
      </div>

      <div className="glass-panel rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-amber-400" />
            Hackathon Simulation Controls
          </h3>
          <p className="text-xs text-slate-400">
            Reset simulated incidents, resources, and optimization runs to the clean initial baseline.
          </p>
        </div>
        {canOperate ? (
          <button
            type="button"
            onClick={onResetSimulation}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold"
          >
            <RotateCcw className="w-4 h-4" /> Reset Simulation State
          </button>
        ) : (
          <button
            type="button"
            onClick={onRequireAuth}
            className="px-4 py-2 rounded-xl bg-white/[0.08] hover:bg-white/[0.12] text-white text-xs font-bold"
          >
            Sign in as Responder/Admin
          </button>
        )}
      </div>
    </div>
  );
}
