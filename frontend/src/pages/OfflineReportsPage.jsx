import React, { useCallback, useEffect, useState } from "react";
import { ChevronDown, CloudOff, RefreshCw, Save, Trash2, UploadCloud, Wifi, WifiOff } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { api } from "../services/api";
import { deleteOfflineReport, getAllOfflineReports, saveOfflineReport } from "../utils/offlineDb";

const CONDITION_OPTIONS = [
  "Minor Injuries",
  "Serious Injuries",
  "Critical Condition",
  "Unconscious Person",
];

export default function OfflineReportsPage({ onIncidentCreated, onRequireAuth }) {
  const { user } = useAuth();
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [simulateOffline, setSimulateOffline] = useState(false);
  const [reports, setReports] = useState([]);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [peopleAffected, setPeopleAffected] = useState("1");
  const [incidentConditions, setIncidentConditions] = useState([]);
  const [conditionOpen, setConditionOpen] = useState(false);
  const [category, setCategory] = useState("accident");
  const [syncing, setSyncing] = useState(false);

  const effectiveOnline = isOnline && !simulateOffline;

  const loadReports = useCallback(async () => {
    const items = await getAllOfflineReports();
    setReports(items);
  }, []);

  useEffect(() => {
    loadReports();
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, [loadReports]);

  const syncReport = useCallback(
    async (rep) => {
      if (!user) return;
      await saveOfflineReport({ ...rep, sync_status: "Synchronizing" });
      await loadReports();
      try {
        await api.createIncident({
          title: rep.title,
          description: rep.description,
          latitude: Number(rep.latitude),
          longitude: Number(rep.longitude),
          people_affected: Number(rep.people_affected || 1),
          incident_conditions: rep.incident_conditions || [],
          category_override: rep.category,
          reporter_name: user.name,
          client_report_id: rep.client_report_id,
          submitted_offline: true,
        });
        await saveOfflineReport({ ...rep, sync_status: "Successfully Submitted" });
        if (onIncidentCreated) onIncidentCreated();
      } catch (err) {
        await saveOfflineReport({
          ...rep,
          sync_status: "Synchronization Failed",
          error: err.message,
        });
      }
      await loadReports();
    },
    [user, loadReports, onIncidentCreated]
  );

  // Auto-sync when connectivity returns
  useEffect(() => {
    if (!effectiveOnline || !user) return;
    const pending = reports.filter((r) =>
      ["Saved Locally", "Waiting for Internet", "Synchronization Failed"].includes(r.sync_status)
    );
    if (pending.length === 0 || syncing) return;

    setSyncing(true);
    (async () => {
      for (const rep of pending) {
        await syncReport(rep);
      }
      setSyncing(false);
    })();
  }, [effectiveOnline, user, reports, syncing, syncReport]);

  const handleSaveOffline = async (e) => {
    e.preventDefault();
    const ppl = Number(peopleAffected);
    if (!Number.isInteger(ppl) || ppl < 1) return;

    let lat = 12.9716;
    let lng = 77.5946;
    if (navigator.geolocation) {
      try {
        const pos = await new Promise((resolve, reject) =>
          navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 3000 })
        );
        lat = Number(pos.coords.latitude.toFixed(6));
        lng = Number(pos.coords.longitude.toFixed(6));
      } catch {
        // Fallback to default coordinates when GPS is unavailable offline
      }
    }

    const clientReportId = `OFF-${Date.now()}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
    const record = {
      client_report_id: clientReportId,
      title: title.trim(),
      description: description.trim(),
      people_affected: ppl,
      incident_conditions: incidentConditions,
      category,
      latitude: lat,
      longitude: lng,
      created_at: new Date().toISOString(),
      sync_status: effectiveOnline ? "Saved Locally" : "Waiting for Internet",
    };
    await saveOfflineReport(record);
    setTitle("");
    setDescription("");
    setPeopleAffected("1");
    setIncidentConditions([]);
    setConditionOpen(false);
    await loadReports();

    if (effectiveOnline && user) {
      await syncReport(record);
    }
  };

  return (
    <div className="space-y-5 animate-page-enter">
      <div className="glass-panel rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <CloudOff className="w-5 h-5 text-amber-400" />
            Offline Emergency Reporting (IndexedDB + Auto-Sync)
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Reports saved offline persist across refreshes and automatically synchronize with idempotency keys once internet returns.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold ${
              effectiveOnline
                ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                : "bg-red-500/15 text-red-300 border border-red-500/30"
            }`}
          >
            {effectiveOnline ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
            {effectiveOnline ? "Online" : "Offline Mode"}
          </span>

          <button
            type="button"
            onClick={() => setSimulateOffline(!simulateOffline)}
            className="px-3 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/[0.1] text-xs font-semibold text-slate-200"
          >
            {simulateOffline ? "Restore Connection" : "Simulate Offline"}
          </button>
        </div>
      </div>

      {!user && (
        <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/30 text-xs text-amber-200 flex items-center justify-between">
          <span>Sign in to synchronize saved offline reports to the backend.</span>
          <button type="button" onClick={onRequireAuth} className="px-3 py-1 rounded bg-red-600 text-white font-bold">
            Sign In
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <form onSubmit={handleSaveOffline} className="lg:col-span-5 glass-panel rounded-2xl p-5 space-y-3.5">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Save className="w-4 h-4 text-blue-400" /> Prepare Emergency Report
          </h3>
          <div>
            <label htmlFor="off-title" className="block text-xs font-semibold text-slate-300 mb-1">Title</label>
            <input id="off-title" required minLength={3} value={title} onChange={(e) => setTitle(e.target.value)} className="w-full rounded-xl bg-[#0B1426] border border-white/[0.1] px-3 py-2 text-sm text-white" />
          </div>
          <div>
            <label htmlFor="off-desc" className="block text-xs font-semibold text-slate-300 mb-1">Description</label>
            <textarea id="off-desc" required minLength={10} rows={3} value={description} onChange={(e) => setDescription(e.target.value)} className="w-full rounded-xl bg-[#0B1426] border border-white/[0.1] px-3 py-2 text-sm text-white" />
          </div>
          <div>
            <label htmlFor="off-people" className="block text-xs font-semibold text-slate-300 mb-1">
              How many people are affected? <span className="text-red-400">*</span>
            </label>
            <input
              id="off-people"
              type="number"
              min={1}
              step={1}
              required
              value={peopleAffected}
              onChange={(e) => setPeopleAffected(e.target.value)}
              className="w-full rounded-xl bg-[#0B1426] border border-white/[0.1] px-3 py-2 text-sm text-white"
            />
          </div>
          <div className="relative">
            <label htmlFor="off-cond-btn" className="block text-xs font-semibold text-slate-300 mb-1">
              Incident Condition (Optional)
            </label>
            <button
              id="off-cond-btn"
              type="button"
              aria-expanded={conditionOpen}
              onClick={() => setConditionOpen((o) => !o)}
              className="w-full flex items-center justify-between rounded-xl bg-[#0B1426] border border-white/[0.1] px-3 py-2 text-sm text-white text-left"
            >
              <span className={incidentConditions.length === 0 ? "text-slate-400" : "text-white"}>
                {incidentConditions.length === 0 ? "Select conditions (optional)..." : incidentConditions.join(", ")}
              </span>
              <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
            </button>
            {conditionOpen && (
              <div className="absolute z-30 mt-1 w-full rounded-xl border border-white/[0.12] bg-[#0B1426] shadow-2xl p-2 space-y-1">
                {CONDITION_OPTIONS.map((opt) => {
                  const checked = incidentConditions.includes(opt);
                  return (
                    <label key={opt} className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-white/[0.06] cursor-pointer text-xs text-slate-200">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setIncidentConditions((prev) =>
                            checked ? prev.filter((c) => c !== opt) : [...prev, opt]
                          )
                        }
                      />
                      <span>{opt}</span>
                    </label>
                  );
                })}
              </div>
            )}
          </div>
          <div>
            <label htmlFor="off-cat" className="block text-xs font-semibold text-slate-300 mb-1">Category</label>
            <select id="off-cat" value={category} onChange={(e) => setCategory(e.target.value)} className="w-full rounded-xl bg-[#0B1426] border border-white/[0.1] px-3 py-2 text-xs text-white">
              <option value="accident">Accident</option>
              <option value="fire">Fire</option>
              <option value="medical">Medical</option>
              <option value="traffic">Traffic</option>
              <option value="flood">Flood</option>
            </select>
          </div>
          <button type="submit" className="w-full py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold">
            {effectiveOnline ? "Save & Sync Report" : "Save Locally to IndexedDB"}
          </button>
        </form>

        <div className="lg:col-span-7 glass-panel rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <UploadCloud className="w-4 h-4 text-emerald-400" /> IndexedDB Local Queue ({reports.length})
          </h3>
          <div className="space-y-2.5">
            {reports.length === 0 ? (
              <p className="text-xs text-slate-400">No offline reports queued.</p>
            ) : (
              reports.map((rep) => (
                <div key={rep.client_report_id} className="p-3.5 rounded-xl bg-white/[0.03] border border-white/[0.07] text-xs space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-bold text-slate-400">{rep.client_report_id}</span>
                    <span
                      className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                        rep.sync_status === "Successfully Submitted"
                          ? "bg-emerald-500/20 text-emerald-300"
                          : rep.sync_status === "Synchronization Failed"
                          ? "bg-red-500/20 text-red-300"
                          : "bg-amber-500/20 text-amber-300"
                      }`}
                    >
                      {rep.sync_status}
                    </span>
                  </div>
                  <div className="font-bold text-white">{rep.title}</div>
                  <div className="text-slate-400">{rep.description}</div>
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[11px] text-slate-500">
                      {new Date(rep.created_at).toLocaleString()}
                    </span>
                    <div className="flex items-center gap-2">
                      {rep.sync_status !== "Successfully Submitted" && effectiveOnline && user && (
                        <button
                          type="button"
                          onClick={() => syncReport(rep)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-blue-600 text-white font-bold"
                        >
                          <RefreshCw className="w-3 h-3" /> Retry
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteOfflineReport(rep.client_report_id);
                          loadReports();
                        }}
                        aria-label="Delete offline report"
                        className="p-1 text-slate-400 hover:text-red-400"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
