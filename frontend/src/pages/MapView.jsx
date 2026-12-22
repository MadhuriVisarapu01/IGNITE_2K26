import React, { useState } from "react";
import { MapPin } from "lucide-react";
import CategoryBadge from "../components/CategoryBadge";
import EmergencyMap from "../components/EmergencyMap";
import StatusBadge from "../components/StatusBadge";

export default function MapView({ incidents, onSelectIncident }) {
  const [focusCenter, setFocusCenter] = useState(null);
  const [categoryFilter, setCategoryFilter] = useState("");

  const visible = categoryFilter
    ? incidents.filter((i) => i.ai_classification?.predicted_category === categoryFilter)
    : incidents;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <div className="lg:col-span-8 bg-white text-slate-900 rounded-2xl shadow-xl border border-slate-200 p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-slate-900">Live Emergency Map</h2>
            <p className="text-xs text-slate-600">
              Interactive OpenStreetMap markers colored by AI-predicted incident category.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {["", "accident", "fire", "medical", "traffic"].map((cat) => (
              <button
                key={cat || "all"}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize ${
                  categoryFilter === cat
                    ? "bg-red-600 text-white"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                {cat || "All"}
              </button>
            ))}
          </div>
        </div>

        <EmergencyMap
          incidents={visible}
          heightClass="h-[520px]"
          focusCenter={focusCenter}
          onSelectIncident={onSelectIncident}
        />
      </div>

      <aside className="lg:col-span-4 bg-white text-slate-900 rounded-2xl shadow-xl border border-slate-200 p-5 flex flex-col max-h-[620px]">
        <h3 className="text-base font-bold mb-3 flex items-center gap-2">
          <MapPin className="w-4 h-4 text-red-600" aria-hidden="true" />
          Incident Coordinates ({visible.length})
        </h3>
        <div className="space-y-3 overflow-y-auto pr-1">
          {visible.map((inc) => (
            <button
              key={inc.id}
              type="button"
              onClick={() => setFocusCenter([inc.latitude, inc.longitude])}
              className="w-full text-left p-3.5 rounded-xl border border-slate-200 hover:border-red-400 hover:bg-slate-50 transition space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-mono font-bold text-slate-500">{inc.id}</span>
                <StatusBadge status={inc.status} />
              </div>
              <p className="font-bold text-sm text-slate-900 line-clamp-1">{inc.title}</p>
              <div className="flex items-center justify-between gap-2">
                <CategoryBadge category={inc.ai_classification?.predicted_category} />
                <span className="text-[11px] font-mono text-slate-500">
                  {inc.latitude.toFixed(3)}, {inc.longitude.toFixed(3)}
                </span>
              </div>
            </button>
          ))}
        </div>
      </aside>
    </div>
  );
}
