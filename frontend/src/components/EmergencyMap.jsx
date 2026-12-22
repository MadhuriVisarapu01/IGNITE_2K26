import React, { useEffect } from "react";
import { CircleMarker, MapContainer, Polyline, Popup, TileLayer, useMap } from "react-leaflet";
import CategoryBadge from "./CategoryBadge";
import PriorityBadge from "./PriorityBadge";
import StatusBadge from "./StatusBadge";

const CATEGORY_COLORS = {
  ACCIDENT: "#f97316",
  FIRE: "#dc2626",
  MEDICAL: "#e11d48",
  TRAFFIC: "#0284c7",
  FLOOD: "#0ea5e9",
};

const RESOURCE_COLORS = {
  AMBULANCE: "#2563eb",
  FIRE_UNIT: "#ea580c",
  RESCUE_TEAM: "#16a34a",
  MEDICAL_TEAM: "#0d9488",
  HOSPITAL: "#9333ea",
};

function MapRecenter({ center }) {
  const map = useMap();
  useEffect(() => {
    if (center) {
      map.setView(center, map.getZoom(), { animate: true });
    }
  }, [center, map]);
  return null;
}

export default function EmergencyMap({
  incidents = [],
  resources = [],
  recommendations = [],
  heightClass = "h-[480px]",
  onSelectIncident,
  focusCenter = null,
}) {
  const defaultCenter =
    focusCenter ||
    (incidents.length > 0
      ? [incidents[0].latitude, incidents[0].longitude]
      : [12.9716, 77.5946]);

  const incidentById = Object.fromEntries(
    incidents.map((i) => [i.incident_id || i.id, i])
  );
  const resourceById = Object.fromEntries(
    resources.map((r) => [r.resource_id, r])
  );
  const recByIncidentId = Object.fromEntries(
    recommendations.map((r) => [r.incident_id, r])
  );

  return (
    <div className={`w-full ${heightClass} rounded-xl overflow-hidden border border-slate-700 shadow-inner bg-slate-900`}>
      <MapContainer
        center={defaultCenter}
        zoom={13}
        scrollWheelZoom={true}
        className="w-full h-full"
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {focusCenter && <MapRecenter center={focusCenter} />}

        {/* Allocation Route Polylines (Simulated) */}
        {recommendations.map((rec) => {
          const inc = incidentById[rec.incident_id];
          const res = resourceById[rec.resource_id];
          if (!inc || !res) return null;
          return (
            <Polyline
              key={rec.assignment_id}
              positions={[
                [res.latitude, res.longitude],
                [inc.latitude, inc.longitude],
              ]}
              pathOptions={{
                color: rec.approval_status === "APPROVED" ? "#10b981" : "#38bdf8",
                weight: 3,
                dashArray: rec.approval_status === "APPROVED" ? undefined : "6, 6",
                opacity: 0.85,
              }}
            />
          );
        })}

        {/* Resource & Hospital Markers */}
        {resources.map((res) => {
          const color = RESOURCE_COLORS[res.category] || "#2563eb";
          const isUnavailable = res.availability === "UNAVAILABLE";
          return (
            <CircleMarker
              key={res.resource_id}
              center={[res.latitude, res.longitude]}
              radius={res.category === "HOSPITAL" ? 10 : 8}
              pathOptions={{
                color: isUnavailable ? "#ef4444" : "#ffffff",
                weight: 2,
                fillColor: isUnavailable ? "#64748b" : color,
                fillOpacity: 0.9,
              }}
            >
              <Popup minWidth={210}>
                <div className="space-y-1.5 text-slate-900">
                  <div className="text-[11px] font-mono font-bold text-slate-500">
                    {res.resource_id} • {res.category}
                  </div>
                  <h4 className="font-bold text-sm">{res.name}</h4>
                  <div className="text-xs">
                    Availability:{" "}
                    <strong className={res.availability === "AVAILABLE" ? "text-emerald-700" : "text-amber-700"}>
                      {res.availability}
                    </strong>
                  </div>
                  <div className="text-[11px] text-slate-600">
                    Capabilities: {(res.capabilities || []).join(", ") || "Standard"}
                  </div>
                  <div className="text-[10px] text-slate-500 italic">
                    Simulated Resource Location
                  </div>
                </div>
              </Popup>
            </CircleMarker>
          );
        })}

        {/* Incident Markers */}
        {incidents.map((inc) => {
          const incId = inc.incident_id || inc.id;
          const category = String(inc.category || inc.ai_classification?.predicted_category || "ACCIDENT").toUpperCase();
          const color = CATEGORY_COLORS[category] || "#dc2626";
          const rec = recByIncidentId[incId];

          return (
            <CircleMarker
              key={incId}
              center={[inc.latitude, inc.longitude]}
              radius={inc.priority === "CRITICAL" ? 13 : 10}
              pathOptions={{
                color: inc.priority === "CRITICAL" ? "#fef08a" : "#ffffff",
                weight: inc.priority === "CRITICAL" ? 3 : 2,
                fillColor: color,
                fillOpacity: String(inc.status).toUpperCase() === "RESOLVED" ? 0.45 : 0.95,
              }}
            >
              <Popup minWidth={250}>
                <div className="space-y-2 text-slate-900 p-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-mono font-bold text-slate-500">{incId}</span>
                    <PriorityBadge priority={inc.priority} />
                  </div>
                  <h3 className="font-bold text-sm leading-snug">{inc.title}</h3>
                  <div className="flex items-center gap-2 flex-wrap">
                    <CategoryBadge category={category.toLowerCase()} />
                    <StatusBadge status={String(inc.status).toLowerCase()} />
                  </div>
                  <p className="text-xs text-slate-600 line-clamp-2">{inc.description}</p>
                  {rec && (
                    <div className="p-2 rounded bg-sky-50 border border-sky-200 text-[11px] text-sky-950">
                      <strong>Recommended:</strong> {rec.resource_name} (~{rec.estimated_travel_time_min} min ETA)
                    </div>
                  )}
                  {onSelectIncident && (
                    <button
                      type="button"
                      onClick={() => onSelectIncident(inc)}
                      className="w-full mt-1 px-3 py-1.5 rounded bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
                    >
                      Inspect Intelligence
                    </button>
                  )}
                </div>
              </Popup>
            </CircleMarker>
          );
        })}
      </MapContainer>
    </div>
  );
}
