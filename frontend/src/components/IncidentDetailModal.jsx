import React, { useState } from "react";
import { AlertTriangle, CheckCircle2, MapPin, ShieldCheck, User, X } from "lucide-react";
import CategoryBadge from "./CategoryBadge";
import StatusBadge from "./StatusBadge";

export default function IncidentDetailModal({
  incident,
  canRespond,
  onClose,
  onAccept,
  onUpdateStatus,
}) {
  const [status, setStatus] = useState(incident.status);
  const [notes, setNotes] = useState(incident.responder_notes || "");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  if (!incident) return null;

  const ai = incident.ai_classification;
  const probabilities = Object.entries(ai?.probabilities || {});

  const handleAccept = async () => {
    setError("");
    setSubmitting(true);
    try {
      await onAccept(incident.id);
      setStatus("accepted");
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatusSave = async (e) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      await onUpdateStatus(incident.id, { status, responder_notes: notes });
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="incident-modal-title"
    >
      <div className="bg-white text-slate-900 rounded-2xl shadow-2xl border border-slate-200 max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-4 p-6 border-b border-slate-200">
          <div>
            <div className="flex items-center gap-2 flex-wrap mb-1">
              <span className="text-xs font-mono font-bold text-slate-500">{incident.id}</span>
              <StatusBadge status={incident.status} />
              <CategoryBadge category={ai?.predicted_category} />
            </div>
            <h2 id="incident-modal-title" className="text-xl font-bold text-slate-900">
              {incident.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close incident details"
            className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {error && (
            <div role="alert" className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800">
              {error}
            </div>
          )}

          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">
              Incident Description
            </h3>
            <p className="text-sm text-slate-800 leading-relaxed bg-slate-50 p-3.5 rounded-lg border border-slate-200">
              {incident.description}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-1 flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-red-600" aria-hidden="true" />
                Location
              </p>
              <p className="font-medium text-slate-900">
                {incident.location_address || "Coordinates captured via GPS"}
              </p>
              <p className="text-xs font-mono text-slate-600 mt-1">
                {incident.latitude.toFixed(5)}, {incident.longitude.toFixed(5)}
              </p>
            </div>

            <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-1 flex items-center gap-1">
                <User className="w-3.5 h-3.5 text-slate-600" aria-hidden="true" />
                Reporter &amp; Responder
              </p>
              <p className="text-slate-900 font-medium">Reporter: {incident.reporter_name}</p>
              <p className="text-xs text-slate-600 mt-1">
                Assigned: {incident.accepted_by_name || "Unassigned"}
              </p>
            </div>
          </div>

          {/* AI Classification Details */}
          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                AI Classification Engine ({ai?.model_version})
              </h3>
              <span className="text-sm font-bold text-slate-900">
                {Math.round((ai?.confidence || 0) * 100)}% Confidence
              </span>
            </div>

            {ai?.human_review_recommended ? (
              <div className="flex items-start gap-2 p-2.5 rounded-lg bg-amber-50 border border-amber-300 text-xs text-amber-900">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" aria-hidden="true" />
                <div>
                  <span className="font-bold">Human Review Recommended:</span>{" "}
                  {ai.review_reason || "Low model confidence or close category scores."}
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-2 p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
                <ShieldCheck className="w-4 h-4 shrink-0 text-emerald-700" aria-hidden="true" />
                <span>High-confidence automated classification.</span>
              </div>
            )}

            <div className="space-y-1.5">
              {probabilities.map(([cat, prob]) => (
                <div key={cat} className="flex items-center gap-3 text-xs">
                  <span className="w-20 capitalize font-medium text-slate-700">{cat}</span>
                  <div className="flex-1 h-2 bg-slate-200 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-slate-800 rounded-full"
                      style={{ width: `${Math.round(prob * 100)}%` }}
                    />
                  </div>
                  <span className="w-12 text-right font-mono text-slate-700">
                    {Math.round(prob * 100)}%
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Responder Actions (RBAC protected) */}
          {canRespond ? (
            <form onSubmit={handleStatusSave} className="pt-2 border-t border-slate-200 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-sm font-bold text-slate-900">
                  Simulated Responder Actions
                </h3>
                {incident.status === "reported" && (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleAccept}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white text-sm font-semibold min-h-[44px]"
                  >
                    <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                    Accept Incident
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="modal-status" className="block text-xs font-semibold text-slate-700 mb-1">
                    Update Status
                  </label>
                  <select
                    id="modal-status"
                    value={status}
                    onChange={(e) => setStatus(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 bg-white min-h-[44px]"
                  >
                    <option value="reported">Reported</option>
                    <option value="accepted">Accepted</option>
                    <option value="en_route">En Route</option>
                    <option value="resolved">Resolved</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="modal-notes" className="block text-xs font-semibold text-slate-700 mb-1">
                    Responder Notes
                  </label>
                  <input
                    id="modal-notes"
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Dispatch update or field notes..."
                    className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 min-h-[44px]"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2.5 rounded-lg border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-50 min-h-[44px]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-semibold min-h-[44px]"
                >
                  {submitting ? "Saving..." : "Save Update"}
                </button>
              </div>
            </form>
          ) : (
            <div className="p-3 rounded-lg bg-slate-100 border border-slate-200 text-xs text-slate-700">
              Sign in with a <strong>Responder</strong> role to accept incidents or update response status.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
