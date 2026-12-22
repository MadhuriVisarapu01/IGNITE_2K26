import React, { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Eye,
  Filter,
  History,
  Navigation,
  RefreshCw,
  ShieldAlert,
} from "lucide-react";
import CategoryBadge from "../components/CategoryBadge";
import PriorityBadge from "../components/PriorityBadge";
import StatusBadge from "../components/StatusBadge";
import { useAuth } from "../context/AuthContext";

export default function ResponderDashboard({
  incidents,
  loading,
  onRefresh,
  onSelectIncident,
  onAcceptIncident,
  onRequireAuth,
}) {
  const { user } = useAuth();
  const [statusFilter, setStatusFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [availability, setAvailability] = useState("AVAILABLE");
  const [actionError, setActionError] = useState("");

  const canRespond = user && (user.role === "responder" || user.role === "admin");

  const filtered = incidents.filter((inc) => {
    if (statusFilter && String(inc.status).toUpperCase() !== statusFilter) return false;
    const cat = String(inc.category || inc.ai_classification?.predicted_category || "").toUpperCase();
    if (categoryFilter && cat !== categoryFilter) return false;
    return true;
  });

  const assignmentHistory = incidents.filter(
    (inc) => inc.accepted_by_name || inc.assigned_resource
  );

  const handleQuickAccept = async (id) => {
    setActionError("");
    try {
      await onAcceptIncident(id);
    } catch (err) {
      setActionError(err.message);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Responder Availability */}
      <div className="bg-white text-slate-900 rounded-2xl shadow-xl border border-slate-200 p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Responder Command Queue</h2>
          <p className="text-sm text-slate-600 mt-0.5">
            View AI-generated incident intelligence, navigate to coordinates, accept assignments, and update status.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {canRespond && (
            <div className="flex items-center gap-2 bg-slate-100 px-3 py-1.5 rounded-lg border border-slate-200">
              <label htmlFor="resp-avail" className="text-xs font-bold text-slate-700">
                My Status:
              </label>
              <select
                id="resp-avail"
                value={availability}
                onChange={(e) => setAvailability(e.target.value)}
                className="text-xs font-bold bg-white border border-slate-300 rounded px-2 py-1"
              >
                <option value="AVAILABLE">AVAILABLE</option>
                <option value="BUSY">BUSY</option>
                <option value="UNAVAILABLE">UNAVAILABLE</option>
              </select>
            </div>
          )}

          {!canRespond && (
            <button
              type="button"
              onClick={onRequireAuth}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold min-h-[44px]"
            >
              <ShieldAlert className="w-4 h-4" aria-hidden="true" />
              Switch to Responder Role
            </button>
          )}
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold min-h-[44px]"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
            Refresh Queue
          </button>
        </div>
      </div>

      {actionError && (
        <div role="alert" className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800">
          {actionError}
        </div>
      )}

      {/* Incident Queue Table */}
      <div className="bg-white text-slate-900 rounded-2xl shadow-xl border border-slate-200 overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-600">
            <Filter className="w-4 h-4" aria-hidden="true" />
            Filters
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="filter-status" className="text-xs font-semibold text-slate-700">
              Status:
            </label>
            <select
              id="filter-status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs bg-white min-h-[38px]"
            >
              <option value="">All Statuses</option>
              <option value="REPORTED">REPORTED</option>
              <option value="UNDER_REVIEW">UNDER_REVIEW</option>
              <option value="ASSIGNED">ASSIGNED</option>
              <option value="EN_ROUTE">EN_ROUTE</option>
              <option value="RESOLVED">RESOLVED</option>
              <option value="CLOSED">CLOSED</option>
            </select>
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="filter-category" className="text-xs font-semibold text-slate-700">
              Category:
            </label>
            <select
              id="filter-category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs bg-white min-h-[38px]"
            >
              <option value="">All Categories</option>
              <option value="ACCIDENT">ACCIDENT</option>
              <option value="FIRE">FIRE</option>
              <option value="MEDICAL">MEDICAL</option>
              <option value="TRAFFIC">TRAFFIC</option>
              <option value="FLOOD">FLOOD</option>
            </select>
          </div>

          <span className="ml-auto text-xs font-semibold text-slate-500">
            Showing {filtered.length} of {incidents.length} incidents
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th scope="col" className="py-3.5 px-4">Incident</th>
                <th scope="col" className="py-3.5 px-4">Priority &amp; AI Triage</th>
                <th scope="col" className="py-3.5 px-4">Status</th>
                <th scope="col" className="py-3.5 px-4">Route</th>
                <th scope="col" className="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-slate-500 text-sm">
                    No incidents match the selected filters.
                  </td>
                </tr>
              ) : (
                filtered.map((inc) => {
                  const ai = inc.ai_classification;
                  const incId = inc.incident_id || inc.id;
                  const mapsUrl = `https://www.openstreetmap.org/?mlat=${inc.latitude}&mlon=${inc.longitude}#map=16/${inc.latitude}/${inc.longitude}`;
                  return (
                    <tr key={incId} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-4 px-4 max-w-xs">
                        <div className="text-[11px] font-mono font-semibold text-slate-500">{incId}</div>
                        <div className="font-bold text-slate-900 line-clamp-1">{inc.title}</div>
                        {inc.potential_duplicate_of && (
                          <div className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-bold mt-0.5">
                            Possible duplicate of {inc.potential_duplicate_of} ({Math.round((inc.duplicate_similarity || 0) * 100)}%)
                          </div>
                        )}
                        <div className="text-xs text-slate-500 line-clamp-1">
                          {inc.location_address || `${inc.latitude.toFixed(4)}, ${inc.longitude.toFixed(4)}`}
                        </div>
                      </td>
                      <td className="py-4 px-4">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <PriorityBadge priority={inc.priority} />
                          <CategoryBadge category={String(inc.category || ai?.predicted_category || "accident").toLowerCase()} />
                          <span className="text-xs font-bold text-slate-700">
                            {Math.round((ai?.confidence || 0) * 100)}%
                          </span>
                        </div>
                        {ai?.human_review_recommended && (
                          <div className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700">
                            <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                            Human Review
                          </div>
                        )}
                      </td>
                      <td className="py-4 px-4">
                        <StatusBadge status={String(inc.status).toLowerCase()} />
                      </td>
                      <td className="py-4 px-4">
                        <a
                          href={mapsUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 hover:underline"
                        >
                          <Navigation className="w-3.5 h-3.5" aria-hidden="true" />
                          Route
                          <ExternalLink className="w-3 h-3" aria-hidden="true" />
                        </a>
                      </td>
                      <td className="py-4 px-4 text-right space-x-2 whitespace-nowrap">
                        {canRespond && String(inc.status).toUpperCase() === "REPORTED" && (
                          <button
                            type="button"
                            onClick={() => handleQuickAccept(incId)}
                            className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold min-h-[38px]"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                            Accept
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onSelectIncident(inc)}
                          className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold min-h-[38px]"
                        >
                          <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                          Details
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Assignment History */}
      <div className="bg-white text-slate-900 rounded-2xl shadow-xl border border-slate-200 p-5 space-y-3">
        <h3 className="text-base font-bold flex items-center gap-2">
          <History className="w-4 h-4 text-slate-700" aria-hidden="true" />
          Assignment History ({assignmentHistory.length})
        </h3>
        {assignmentHistory.length === 0 ? (
          <p className="text-xs text-slate-500">No assignments accepted yet.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {assignmentHistory.map((item) => (
              <div key={item.incident_id || item.id} className="p-3 rounded-xl border border-slate-200 bg-slate-50 text-xs space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-mono font-bold text-slate-600">{item.incident_id || item.id}</span>
                  <StatusBadge status={String(item.status).toLowerCase()} />
                </div>
                <div className="font-bold text-slate-900">{item.title}</div>
                <div className="text-slate-600">
                  Assigned: <strong>{item.accepted_by_name || item.assigned_resource}</strong>
                </div>
                {item.responder_notes && (
                  <div className="text-slate-500 italic">Note: {item.responder_notes}</div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
