import React, { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import {
  MapContainer,
  Marker,
  Polyline,
  Popup,
  TileLayer,
  Tooltip as LeafletTooltip,
  useMap,
} from "react-leaflet";
import {
  Crosshair,
  Expand,
  Layers,
  Minimize2,
  Navigation,
  Radio,
  Wifi,
  WifiOff,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import CategoryBadge from "./CategoryBadge";
import PriorityBadge from "./PriorityBadge";
import StatusBadge from "./StatusBadge";
import { useAuth } from "../context/AuthContext";
import { api } from "../services/api";

function createCustomIcon({ color, label, pulse = false, resolved = false }) {
  const opacity = resolved ? "0.55" : "1";
  const ring = pulse
    ? `<span style="position:absolute;inset:-4px;border-radius:9999px;border:2px solid #fca5a5;animation:ping 1.5s cubic-bezier(0,0,0.2,1) infinite;"></span>`
    : "";
  const html = `
    <div style="position:relative;width:28px;height:28px;display:flex;align-items:center;justify-content:center;opacity:${opacity};">
      ${ring}
      <div style="width:26px;height:26px;border-radius:9999px;background:${color};border:2px solid #ffffff;box-shadow:0 2px 6px rgba(0,0,0,0.45);display:flex;align-items:center;justify-content:center;color:#ffffff;font-size:11px;font-weight:800;font-family:sans-serif;">
        ${label}
      </div>
    </div>
  `;
  return L.divIcon({
    html,
    className: "",
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    popupAnchor: [0, -14],
  });
}

const RESOURCE_META = {
  AMBULANCE: { color: "#2563eb", short: "A" },
  FIRE_UNIT: { color: "#ea580c", short: "F" },
  RESCUE_TEAM: { color: "#16a34a", short: "R" },
  MEDICAL_TEAM: { color: "#16a34a", short: "M" },
  HOSPITAL: { color: "#9333ea", short: "H" },
};

function MapController({ focusCenter, fitTrigger, points }) {
  const map = useMap();

  useEffect(() => {
    if (focusCenter) {
      map.setView(focusCenter, Math.max(map.getZoom(), 14), { animate: true });
    }
  }, [focusCenter, map]);

  useEffect(() => {
    if (fitTrigger > 0 && points.length > 0) {
      const bounds = L.latLngBounds(points);
      map.fitBounds(bounds, { padding: [40, 40], maxZoom: 15, animate: true });
    }
  }, [fitTrigger, points, map]);

  return null;
}

function ZoomControls({ onFitBounds, onLocateUser }) {
  const map = useMap();
  return (
    <div className="leaflet-top leaflet-right" style={{ marginTop: "10px", marginRight: "10px", pointerEvents: "auto" }}>
      <div className="flex flex-col gap-1.5 bg-[#080F1F]/90 border border-slate-700 p-1.5 rounded-xl shadow-lg">
        <button
          type="button"
          onClick={() => map.zoomIn()}
          title="Zoom in"
          aria-label="Zoom in"
          className="p-1.5 rounded-lg bg-[#111C30] hover:bg-slate-700 text-white"
        >
          <ZoomIn className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => map.zoomOut()}
          title="Zoom out"
          aria-label="Zoom out"
          className="p-1.5 rounded-lg bg-[#111C30] hover:bg-slate-700 text-white"
        >
          <ZoomOut className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={onFitBounds}
          title="Auto-fit all markers"
          aria-label="Auto-fit all markers"
          className="p-1.5 rounded-lg bg-[#111C30] hover:bg-slate-700 text-sky-300"
        >
          <Navigation className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={onLocateUser}
          title="Center on my GPS"
          aria-label="Center on my GPS"
          className="p-1.5 rounded-lg bg-[#111C30] hover:bg-slate-700 text-emerald-400"
        >
          <Crosshair className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}

export default function EmergencyMap({
  incidents = [],
  resources = [],
  recommendations = [],
  heightClass = "h-[500px]",
  onSelectIncident,
  focusCenter = null,
  connectionStatus = "Connected",
  lastUpdate = null,
  networkError = "",
}) {
  const { user } = useAuth();
  const canShareGps = Boolean(user && (user.role === "responder" || user.role === "admin"));

  const [showIncidents, setShowIncidents] = useState(true);
  const [showResources, setShowResources] = useState(true);
  const [showRoutes, setShowRoutes] = useState(true);
  const [showLegend, setShowLegend] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [incidentFilter, setIncidentFilter] = useState("ALL");
  const [resourceFilter, setResourceFilter] = useState("ALL");
  const [fitTrigger, setFitTrigger] = useState(0);
  const [userCenter, setUserCenter] = useState(null);

  // Authorized responder live GPS sharing state
  const [sharingGps, setSharingGps] = useState(false);
  const [gpsResourceId, setGpsResourceId] = useState("");
  const [gpsMessage, setGpsMessage] = useState("");
  const watchIdRef = useRef(null);

  const visibleIncidents = useMemo(() => {
    return incidents.filter((inc) => {
      const statusUp = String(inc.status || "").toUpperCase();
      if (incidentFilter === "CRITICAL") return inc.priority === "CRITICAL";
      if (incidentFilter === "ACTIVE") return !["RESOLVED", "CLOSED"].includes(statusUp);
      if (incidentFilter === "RESOLVED") return ["RESOLVED", "CLOSED"].includes(statusUp);
      return true;
    });
  }, [incidents, incidentFilter]);

  const visibleResources = useMemo(() => {
    return resources.filter((res) => {
      if (resourceFilter === "ALL") return true;
      return res.category === resourceFilter;
    });
  }, [resources, resourceFilter]);

  const incidentById = useMemo(
    () => Object.fromEntries(incidents.map((i) => [i.incident_id || i.id, i])),
    [incidents]
  );
  const resourceById = useMemo(
    () => Object.fromEntries(resources.map((r) => [r.resource_id, r])),
    [resources]
  );
  const recByIncidentId = useMemo(
    () => Object.fromEntries(recommendations.map((r) => [r.incident_id, r])),
    [recommendations]
  );
  const recByResourceId = useMemo(
    () => Object.fromEntries(recommendations.map((r) => [r.resource_id, r])),
    [recommendations]
  );

  const allPoints = useMemo(() => {
    const pts = [];
    if (showIncidents) {
      visibleIncidents.forEach((i) => pts.push([i.latitude, i.longitude]));
    }
    if (showResources) {
      visibleResources.forEach((r) => pts.push([r.latitude, r.longitude]));
    }
    return pts;
  }, [showIncidents, showResources, visibleIncidents, visibleResources]);

  const activeIncidentCount = incidents.filter(
    (i) => !["RESOLVED", "CLOSED"].includes(String(i.status || "").toUpperCase())
  ).length;
  const availableResourceCount = resources.filter((r) => r.availability === "AVAILABLE").length;

  const handleLocateUser = () => {
    if (!navigator.geolocation) {
      setGpsMessage("Browser geolocation not supported.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserCenter([pos.coords.latitude, pos.coords.longitude]);
        setGpsMessage(`Centered on GPS (±${Math.round(pos.coords.accuracy)}m)`);
      },
      () => setGpsMessage("GPS permission denied or unavailable."),
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const toggleResponderGps = () => {
    if (!canShareGps) return;
    if (sharingGps) {
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      setSharingGps(false);
      setGpsMessage("Live GPS sharing stopped.");
      return;
    }

    const targetId = gpsResourceId || resources.find((r) => r.category !== "HOSPITAL")?.resource_id;
    if (!targetId) {
      setGpsMessage("No field resource available to bind GPS.");
      return;
    }
    if (!navigator.geolocation) {
      setGpsMessage("Geolocation is not supported by this browser.");
      return;
    }

    setGpsResourceId(targetId);
    setSharingGps(true);
    setGpsMessage(`Sharing live GPS for ${targetId}...`);

    watchIdRef.current = navigator.geolocation.watchPosition(
      async (pos) => {
        try {
          await api.updateResource(targetId, {
            latitude: Number(pos.coords.latitude.toFixed(6)),
            longitude: Number(pos.coords.longitude.toFixed(6)),
            is_simulated: false,
          });
          setGpsMessage(
            `Live GPS updated for ${targetId} at ${new Date().toLocaleTimeString()}`
          );
        } catch (err) {
          setGpsMessage(err.message);
        }
      },
      () => {
        setSharingGps(false);
        setGpsMessage("GPS permission denied. Live tracking disabled.");
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 10000 }
    );
  };

  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, []);

  const defaultCenter =
    userCenter ||
    focusCenter ||
    (incidents.length > 0 ? [incidents[0].latitude, incidents[0].longitude] : [12.9716, 77.5946]);

  return (
    <div
      className={`flex flex-col gap-2 ${
        isFullscreen ? "fixed inset-0 z-50 bg-[#080F1F] p-4" : "w-full"
      }`}
    >
      {/* REAL-TIME STATUS BAR */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#0B1426] border border-slate-800 text-[11px]">
        <div className="flex items-center gap-3 flex-wrap">
          <span
            className={`inline-flex items-center gap-1.5 font-bold ${
              connectionStatus === "Connected" ? "text-emerald-400" : "text-red-400"
            }`}
          >
            {connectionStatus === "Connected" ? (
              <Wifi className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <WifiOff className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            Live Connection: {connectionStatus}
          </span>
          <span className="text-slate-400">
            Last Update:{" "}
            <strong className="text-slate-200 font-mono">
              {lastUpdate ? lastUpdate.toLocaleTimeString() : "—"}
            </strong>
          </span>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <span className="text-slate-300">
            Active Incidents: <strong className="text-red-400">{activeIncidentCount}</strong>
          </span>
          <span className="text-slate-300">
            Available Units: <strong className="text-emerald-400">{availableResourceCount}</strong>
          </span>
          <button
            type="button"
            onClick={() => setIsFullscreen(!isFullscreen)}
            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200"
            aria-label={isFullscreen ? "Exit fullscreen map" : "Fullscreen map"}
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Expand className="w-3.5 h-3.5" />}
            <span>{isFullscreen ? "Exit" : "Full Map"}</span>
          </button>
        </div>
      </div>

      {networkError && (
        <div role="alert" className="px-3 py-2 rounded-lg bg-red-950/80 border border-red-700 text-xs text-red-200">
          {networkError}
        </div>
      )}

      {/* FILTER & LAYER CONTROLS */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-2 py-1.5 rounded-xl bg-[#0B1426] border border-slate-800 text-[11px]">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-slate-400 font-semibold flex items-center gap-1">
            <Layers className="w-3.5 h-3.5 text-blue-400" /> Layers:
          </span>
          <button
            type="button"
            onClick={() => setShowIncidents(!showIncidents)}
            className={`px-2 py-1 rounded font-semibold ${
              showIncidents ? "bg-red-600 text-white" : "bg-slate-800 text-slate-400"
            }`}
          >
            Incidents
          </button>
          <button
            type="button"
            onClick={() => setShowResources(!showResources)}
            className={`px-2 py-1 rounded font-semibold ${
              showResources ? "bg-blue-600 text-white" : "bg-slate-800 text-slate-400"
            }`}
          >
            Resources
          </button>
          <button
            type="button"
            onClick={() => setShowRoutes(!showRoutes)}
            className={`px-2 py-1 rounded font-semibold ${
              showRoutes ? "bg-emerald-600 text-white" : "bg-slate-800 text-slate-400"
            }`}
          >
            Routes
          </button>
          <button
            type="button"
            onClick={() => setShowLegend(!showLegend)}
            className="px-2 py-1 rounded font-semibold bg-slate-800 text-slate-200 hover:bg-slate-700"
          >
            Legend
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <select
            aria-label="Filter map incidents"
            value={incidentFilter}
            onChange={(e) => setIncidentFilter(e.target.value)}
            className="rounded bg-[#111C30] border border-slate-700 px-2 py-1 text-[11px] text-slate-200"
          >
            <option value="ALL">Incidents: All</option>
            <option value="ACTIVE">Incidents: Active</option>
            <option value="CRITICAL">Incidents: Critical</option>
            <option value="RESOLVED">Incidents: Resolved</option>
          </select>

          <select
            aria-label="Filter map resources"
            value={resourceFilter}
            onChange={(e) => setResourceFilter(e.target.value)}
            className="rounded bg-[#111C30] border border-slate-700 px-2 py-1 text-[11px] text-slate-200"
          >
            <option value="ALL">Resources: All</option>
            <option value="AMBULANCE">Ambulances</option>
            <option value="FIRE_UNIT">Fire Engines</option>
            <option value="RESCUE_TEAM">Rescue Teams</option>
            <option value="HOSPITAL">Hospitals</option>
          </select>
        </div>
      </div>

      {/* AUTHORIZED RESPONDER GPS SHARING BAR */}
      {canShareGps && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-blue-950/40 border border-blue-800/50 text-[11px]">
          <div className="flex items-center gap-2">
            <Radio className={`w-3.5 h-3.5 ${sharingGps ? "text-emerald-400 animate-pulse" : "text-blue-400"}`} />
            <span className="font-semibold text-blue-200">Responder GPS Tracker:</span>
            <select
              aria-label="Select resource for GPS tracking"
              value={gpsResourceId}
              onChange={(e) => setGpsResourceId(e.target.value)}
              className="rounded bg-[#111C30] border border-slate-700 px-2 py-0.5 text-[11px] text-white"
            >
              {resources
                .filter((r) => r.category !== "HOSPITAL")
                .map((r) => (
                  <option key={r.resource_id} value={r.resource_id}>
                    {r.resource_id} ({r.category})
                  </option>
                ))}
            </select>
            <button
              type="button"
              onClick={toggleResponderGps}
              className={`px-2.5 py-1 rounded font-bold ${
                sharingGps
                  ? "bg-red-600 hover:bg-red-700 text-white"
                  : "bg-emerald-600 hover:bg-emerald-700 text-white"
              }`}
            >
              {sharingGps ? "Stop GPS" : "Share Live GPS"}
            </button>
          </div>
          {gpsMessage && <span className="text-slate-300">{gpsMessage}</span>}
        </div>
      )}

      {showLegend && (
        <div className="flex flex-wrap items-center gap-4 px-3 py-2 rounded-xl bg-[#0B1426] border border-slate-800 text-[11px] text-slate-300">
          <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-full bg-red-600 inline-block" /> Incident (Red)</span>
          <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-full bg-blue-600 inline-block" /> Ambulance (Blue)</span>
          <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-full bg-orange-600 inline-block" /> Fire Engine (Orange)</span>
          <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-full bg-emerald-600 inline-block" /> Rescue Team (Green)</span>
          <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-full bg-purple-600 inline-block" /> Hospital (Purple)</span>
        </div>
      )}

      {/* LEAFLET MAP CONTAINER */}
      <div
        className={`w-full ${
          isFullscreen ? "flex-1" : heightClass
        } rounded-xl overflow-hidden border border-slate-700 shadow-inner bg-slate-900`}
      >
        <MapContainer
          center={defaultCenter}
          zoom={13}
          zoomControl={false}
          scrollWheelZoom={true}
          className="w-full h-full"
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <MapController
            focusCenter={userCenter || focusCenter}
            fitTrigger={fitTrigger}
            points={allPoints}
          />
          <ZoomControls
            onFitBounds={() => setFitTrigger((n) => n + 1)}
            onLocateUser={handleLocateUser}
          />

          {/* Allocation Route Polylines */}
          {showRoutes &&
            recommendations.map((rec) => {
              const inc = incidentById[rec.incident_id];
              const res = resourceById[rec.resource_id];
              if (!inc || !res) return null;
              const isApproved = rec.approval_status === "APPROVED";
              return (
                <Polyline
                  key={rec.assignment_id}
                  positions={[
                    [res.latitude, res.longitude],
                    [inc.latitude, inc.longitude],
                  ]}
                  pathOptions={{
                    color: isApproved ? "#22c55e" : "#38bdf8",
                    weight: isApproved ? 4 : 3,
                    dashArray: isApproved ? undefined : "6, 6",
                    opacity: 0.9,
                  }}
                >
                  <LeafletTooltip sticky>
                    {rec.resource_id} → {rec.incident_id} ({rec.estimated_travel_time_min} min ETA, {rec.distance_km} km)
                  </LeafletTooltip>
                </Polyline>
              );
            })}

          {/* Resource Markers */}
          {showResources &&
            visibleResources.map((res) => {
              const meta = RESOURCE_META[res.category] || { color: "#2563eb", short: "R" };
              const isUnavailable = res.availability === "UNAVAILABLE";
              const rec = recByResourceId[res.resource_id];
              const icon = createCustomIcon({
                color: isUnavailable ? "#64748b" : meta.color,
                label: meta.short,
              });

              return (
                <Marker
                  key={res.resource_id}
                  position={[res.latitude, res.longitude]}
                  icon={icon}
                >
                  <Popup minWidth={230}>
                    <div className="space-y-1.5 text-slate-900">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-mono font-bold text-slate-500">
                          {res.resource_id}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                            res.is_simulated
                              ? "bg-amber-100 text-amber-800"
                              : "bg-emerald-100 text-emerald-800"
                          }`}
                        >
                          {res.is_simulated ? "Simulated" : "Live GPS"}
                        </span>
                      </div>
                      <h4 className="font-bold text-sm">{res.name}</h4>
                      <div className="text-xs">
                        Type: <strong>{res.category}</strong>
                      </div>
                      <div className="text-xs">
                        Availability:{" "}
                        <strong
                          className={
                            res.availability === "AVAILABLE" ? "text-emerald-700" : "text-amber-700"
                          }
                        >
                          {res.availability}
                        </strong>
                      </div>
                      <div className="text-xs">
                        Assigned Incident: <strong>{res.current_assignment || "None"}</strong>
                      </div>
                      {rec && (
                        <div className="text-xs text-blue-800 bg-blue-50 p-1.5 rounded">
                          Est. Travel Time: <strong>{rec.estimated_travel_time_min} min</strong> ({rec.incident_id})
                        </div>
                      )}
                      <div className="text-[11px] text-slate-500">
                        Last GPS Update:{" "}
                        {res.updated_at ? new Date(res.updated_at).toLocaleTimeString() : "—"}
                      </div>
                    </div>
                  </Popup>
                </Marker>
              );
            })}

          {/* Incident Markers (Red) */}
          {showIncidents &&
            visibleIncidents.map((inc) => {
              const incId = inc.incident_id || inc.id;
              const category = String(
                inc.category || inc.ai_classification?.predicted_category || "ACCIDENT"
              ).toUpperCase();
              const statusUp = String(inc.status || "").toUpperCase();
              const isResolved = statusUp === "RESOLVED" || statusUp === "CLOSED";
              const rec = recByIncidentId[incId];
              const icon = createCustomIcon({
                color: isResolved ? "#059669" : "#ef4444",
                label: isResolved ? "✓" : "!",
                pulse: inc.priority === "CRITICAL" && !isResolved,
                resolved: isResolved,
              });

              return (
                <Marker
                  key={incId}
                  position={[inc.latitude, inc.longitude]}
                  icon={icon}
                >
                  <Popup minWidth={260}>
                    <div className="space-y-2 text-slate-900 p-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-mono font-bold text-slate-500">{incId}</span>
                        <PriorityBadge priority={inc.priority} />
                      </div>
                      <h3 className="font-bold text-sm leading-snug">{inc.title}</h3>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <CategoryBadge category={category.toLowerCase()} />
                        <StatusBadge status={statusUp.toLowerCase()} />
                      </div>
                      <p className="text-xs text-slate-700">{inc.description}</p>
                      <div className="text-[11px] text-slate-600 space-y-0.5">
                        <div>
                          GPS:{" "}
                          <span className="font-mono">
                            {inc.latitude.toFixed(4)}, {inc.longitude.toFixed(4)}
                          </span>
                        </div>
                        <div>
                          Reported:{" "}
                          {inc.created_at ? new Date(inc.created_at).toLocaleString() : "—"}
                        </div>
                        <div>
                          Assigned Resource:{" "}
                          <strong>{inc.assigned_resource || "Unassigned"}</strong>
                        </div>
                      </div>
                      {rec && (
                        <div className="p-2 rounded bg-sky-50 border border-sky-200 text-[11px] text-sky-950">
                          <strong>OR-Tools Route:</strong> {rec.resource_name} (~
                          {rec.estimated_travel_time_min} min ETA)
                        </div>
                      )}
                      {onSelectIncident && (
                        <button
                          type="button"
                          onClick={() => onSelectIncident(inc)}
                          className="w-full mt-1 px-3 py-1.5 rounded bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
                        >
                          Inspect Incident
                        </button>
                      )}
                    </div>
                  </Popup>
                </Marker>
              );
            })}
        </MapContainer>
      </div>
    </div>
  );
}
