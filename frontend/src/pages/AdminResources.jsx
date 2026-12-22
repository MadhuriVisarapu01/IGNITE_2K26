import React, { useState } from "react";
import { Plus, ShieldAlert, Truck } from "lucide-react";
import { useAuth } from "../context/AuthContext";

export default function AdminResources({
  resources,
  optimization,
  onCreateResource,
  onUpdateResource,
  onRequireAuth,
}) {
  const { user } = useAuth();
  const canManage = Boolean(user && (user.role === "admin" || user.role === "responder"));

  const [name, setName] = useState("");
  const [category, setCategory] = useState("AMBULANCE");
  const [latitude, setLatitude] = useState("12.9740");
  const [longitude, setLongitude] = useState("77.6010");
  const [capabilities, setCapabilities] = useState("ALS, TRAUMA");
  const [error, setError] = useState("");

  const handleAdd = async (e) => {
    e.preventDefault();
    if (!canManage) {
      onRequireAuth();
      return;
    }
    setError("");
    try {
      await onCreateResource({
        name: name.trim(),
        category,
        latitude: Number(latitude),
        longitude: Number(longitude),
        availability: "AVAILABLE",
        capacity: category === "HOSPITAL" ? 5 : 1,
        capabilities: capabilities.split(",").map((s) => s.trim()).filter(Boolean),
        is_simulated: true,
      });
      setName("");
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white text-slate-900 rounded-2xl shadow-xl border border-slate-200 p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold">Emergency Resources &amp; Administration</h2>
          <p className="text-sm text-slate-600">
            Manage simulated ambulances, fire units, rescue teams, and hospitals. Changing availability triggers OR-Tools re-optimization.
          </p>
        </div>
        {!canManage && (
          <button
            type="button"
            onClick={onRequireAuth}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold"
          >
            <ShieldAlert className="w-4 h-4" />
            Sign In as Responder/Admin
          </button>
        )}
      </div>

      {optimization?.methodology && (
        <div className="bg-[#111B36] border border-slate-700 rounded-2xl p-4 text-xs text-slate-200">
          <strong className="text-sky-300">OR-Tools Optimization Methodology:</strong> {optimization.methodology}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Resource Table */}
        <div className="lg:col-span-8 bg-white text-slate-900 rounded-2xl shadow-xl border border-slate-200 overflow-hidden">
          <div className="p-4 border-b border-slate-200 font-bold flex items-center gap-2">
            <Truck className="w-4 h-4 text-blue-600" />
            Registered Resources ({resources.length})
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
                  <th className="py-3 px-4">Resource</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Capabilities</th>
                  <th className="py-3 px-4">Availability</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {resources.map((res) => (
                  <tr key={res.resource_id}>
                    <td className="py-3 px-4">
                      <div className="font-mono font-bold text-slate-500">{res.resource_id}</div>
                      <div className="font-bold text-slate-900">{res.name}</div>
                    </td>
                    <td className="py-3 px-4 font-semibold">{res.category}</td>
                    <td className="py-3 px-4 text-slate-600">{(res.capabilities || []).join(", ")}</td>
                    <td className="py-3 px-4">
                      <select
                        aria-label={`Availability for ${res.name}`}
                        disabled={!canManage}
                        value={res.availability}
                        onChange={(e) => onUpdateResource(res.resource_id, { availability: e.target.value })}
                        className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs bg-white"
                      >
                        <option value="AVAILABLE">AVAILABLE</option>
                        <option value="ASSIGNED">ASSIGNED</option>
                        <option value="BUSY">BUSY</option>
                        <option value="UNAVAILABLE">UNAVAILABLE</option>
                        <option value="MAINTENANCE">MAINTENANCE</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Register Resource Form */}
        <form
          onSubmit={handleAdd}
          className="lg:col-span-4 bg-white text-slate-900 rounded-2xl shadow-xl border border-slate-200 p-6 space-y-4"
        >
          <h3 className="text-base font-bold flex items-center gap-2">
            <Plus className="w-4 h-4 text-red-600" />
            Register Simulated Resource
          </h3>
          {error && <div className="p-2.5 rounded bg-red-50 text-xs text-red-800">{error}</div>}
          <div>
            <label htmlFor="res-name" className="block text-xs font-semibold mb-1">Resource Name</label>
            <input
              id="res-name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ambulance Charlie-3 (Simulated)"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label htmlFor="res-cat" className="block text-xs font-semibold mb-1">Category</label>
            <select
              id="res-cat"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              <option value="AMBULANCE">AMBULANCE</option>
              <option value="FIRE_UNIT">FIRE_UNIT</option>
              <option value="RESCUE_TEAM">RESCUE_TEAM</option>
              <option value="MEDICAL_TEAM">MEDICAL_TEAM</option>
              <option value="HOSPITAL">HOSPITAL</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="res-lat" className="block text-xs font-semibold mb-1">Latitude</label>
              <input
                id="res-lat"
                required
                value={latitude}
                onChange={(e) => setLatitude(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label htmlFor="res-lng" className="block text-xs font-semibold mb-1">Longitude</label>
              <input
                id="res-lng"
                required
                value={longitude}
                onChange={(e) => setLongitude(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
              />
            </div>
          </div>
          <div>
            <label htmlFor="res-cap" className="block text-xs font-semibold mb-1">Capabilities (comma-separated)</label>
            <input
              id="res-cap"
              value={capabilities}
              onChange={(e) => setCapabilities(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            className="w-full py-2.5 rounded-lg bg-red-600 hover:bg-red-700 text-white font-bold text-sm"
          >
            Add Resource
          </button>
        </form>
      </div>
    </div>
  );
}
