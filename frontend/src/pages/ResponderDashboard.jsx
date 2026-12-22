import React, { useState } from "react";
import { AlertTriangle, CheckCircle2, Eye, Filter, RefreshCw, ShieldAlert } from "lucide-react";
import CategoryBadge from "../components/CategoryBadge";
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
  const [actionError, setActionError] = useState("");

  const canRespond = user && (user.role === "responder" || user.role === "admin");

  const filtered = incidents.filter((inc) => {
    if (statusFilter && inc.status !== statusFilter) return false;
    if (categoryFilter && inc.ai_classification?.predicted_category !== categoryFilter) return false;
    return true;
  });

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
      {/* Header & Role Notice */}
      <div className="bg-white text-slate-900 rounded-2xl shadow-xl border border-slate-200 p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Responder Command Queue</h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Monitor incoming citizen alerts, inspect AI triage confidence, and coordinate simulated rescue units.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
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

      {/* Filters + Table Card */}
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
              <option value="reported">Reported</option>
              <option value="accepted">Accepted</option>
              <option value="en_route">En Route</option>
              <option value="resolved">Resolved</option>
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
              <option value="accident">Accident</option>
              <option value="fire">Fire</option>
              <option value="medical">Medical</option>
              <option value="traffic">Traffic</option>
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
                <th scope="col" className="py-3.5 px-4">AI Triage</th>
                <th scope="col" className="py-3.5 px-4">Status</th>
                <th scope="col" className="py-3.5 px-4">Assigned Unit</th>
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
                  return (
                    <tr key={inc.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-4 px-4 max-w-xs">
                        <div className="text-[11px] font-mono font-semibold text-slate-500">
                          {inc.id}
                        </div>
                        <div className="font-bold text-slate-900 line-clamp-1">{inc.title}</div>
                        <div className="text-xs text-slate-500 line-clamp-1">
                          {inc.location_address || `${inc.latitude.toFixed(4)}, ${inc.longitude.toFixed(4)}`}
                        </div>
                      </td>
                      <td className="py-4 px-4">
                        <div className="flex items-center gap-2 flex-wrap">
                          <CategoryBadge category={ai?.predicted_category} />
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
                        <StatusBadge status={inc.status} />
                      </td>
                      <td className="py-4 px-4 text-xs text-slate-700">
                        {inc.accepted_by_name || <span className="text-slate-400">Unassigned</span>}
                      </td>
                      <td className="py-4 px-4 text-right space-x-2 whitespace-nowrap">
                        {canRespond && inc.status === "reported" && (
                          <button
                            type="button"
                            onClick={() => handleQuickAccept(inc.id)}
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
    </div>
  );
}
