import React, { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Crosshair, ShieldCheck, UserPlus, Users } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { api } from "../services/api";

const VOLUNTEER_CATEGORIES = [
  { id: "FIRST_AID", label: "First-aid trained volunteers" },
  { id: "EVACUATION_ASSISTANCE", label: "Evacuation assistance" },
  { id: "FOOD_WATER", label: "Food and water distribution" },
  { id: "LOCAL_INFO", label: "Local information support" },
  { id: "DISASTER_RELIEF", label: "Disaster relief assistance" },
];

export default function CommunityNetworkPage({ onRequireAuth }) {
  const { user } = useAuth();
  const [volunteers, setVolunteers] = useState([]);
  const [selectedVolId, setSelectedVolId] = useState("");
  const [eligibleRequests, setEligibleRequests] = useState([]);

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [categories, setCategories] = useState(["FIRST_AID"]);
  const [latitude, setLatitude] = useState("12.9720");
  const [longitude, setLongitude] = useState("77.5960");
  const [availability, setAvailability] = useState("AVAILABLE");
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");

  const canVerify = Boolean(user && (user.role === "admin" || user.role === "responder"));

  const loadVolunteers = useCallback(async () => {
    try {
      const list = await api.listVolunteers();
      setVolunteers(list);
      if (list.length > 0 && !selectedVolId) {
        setSelectedVolId(list[0].volunteer_id);
      }
    } catch (err) {
      setError(err.message);
    }
  }, [selectedVolId]);

  useEffect(() => {
    loadVolunteers();
  }, [loadVolunteers]);

  useEffect(() => {
    if (!selectedVolId) return;
    api.getVolunteerRequests(selectedVolId).then(setEligibleRequests).catch(() => setEligibleRequests([]));
  }, [selectedVolId, volunteers]);

  const toggleCat = (id) => {
    setCategories((prev) =>
      prev.includes(id) ? (prev.length > 1 ? prev.filter((c) => c !== id) : prev) : [...prev, id]
    );
  };

  const captureLocation = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLatitude(pos.coords.latitude.toFixed(6));
        setLongitude(pos.coords.longitude.toFixed(6));
        setMsg("GPS location shared.");
      },
      () => setError("GPS permission denied.")
    );
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    setError("");
    setMsg("");
    try {
      const created = await api.registerVolunteer({
        name: name.trim(),
        phone: phone.trim(),
        email: user.email,
        categories,
        latitude: Number(latitude),
        longitude: Number(longitude),
        availability,
      });
      setName("");
      setPhone("");
      setSelectedVolId(created.volunteer_id);
      setMsg(`Registered ${created.volunteer_id}. Awaiting operator verification.`);
      await loadVolunteers();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="space-y-5 animate-page-enter">
      <div className="glass-panel rounded-2xl p-5">
        <h2 className="text-lg font-bold text-white flex items-center gap-2">
          <Users className="w-5 h-5 text-emerald-400" />
          Community Responder Network
        </h2>
        <p className="text-xs text-slate-400 mt-1">
          Verified community volunteers receive safe assistance requests (first-aid, evacuation support, food/water, local info). Dangerous rescue &amp; invasive medical care remain restricted to professional responders.
        </p>
      </div>

      {error && <div role="alert" className="p-3 rounded-xl bg-red-950/80 border border-red-700 text-xs text-red-200">{error}</div>}
      {msg && <div role="status" className="p-3 rounded-xl bg-emerald-950/70 border border-emerald-600 text-xs text-emerald-200">{msg}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Volunteer Registration */}
        <form onSubmit={handleRegister} className="lg:col-span-5 glass-panel rounded-2xl p-5 space-y-3.5">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <UserPlus className="w-4 h-4 text-blue-400" /> Register as Community Volunteer
          </h3>
          <div>
            <label htmlFor="vol-name" className="block text-xs font-semibold text-slate-300 mb-1">Full Name</label>
            <input id="vol-name" required value={name} onChange={(e) => setName(e.target.value)} className="w-full rounded-xl bg-[#0B1426] border border-white/[0.1] px-3 py-2 text-sm text-white" />
          </div>
          <div>
            <label htmlFor="vol-phone" className="block text-xs font-semibold text-slate-300 mb-1">Contact Phone</label>
            <input id="vol-phone" required value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full rounded-xl bg-[#0B1426] border border-white/[0.1] px-3 py-2 text-sm text-white" />
          </div>

          <fieldset className="space-y-1.5">
            <legend className="text-xs font-semibold text-slate-300">Assistance Categories</legend>
            {VOLUNTEER_CATEGORIES.map((c) => (
              <label key={c.id} className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={categories.includes(c.id)}
                  onChange={() => toggleCat(c.id)}
                  className="rounded border-slate-600"
                />
                {c.label}
              </label>
            ))}
          </fieldset>

          <div className="grid grid-cols-2 gap-2">
            <input value={latitude} onChange={(e) => setLatitude(e.target.value)} aria-label="Volunteer latitude" className="rounded-xl bg-[#0B1426] border border-white/[0.1] px-3 py-2 text-xs font-mono text-white" />
            <input value={longitude} onChange={(e) => setLongitude(e.target.value)} aria-label="Volunteer longitude" className="rounded-xl bg-[#0B1426] border border-white/[0.1] px-3 py-2 text-xs font-mono text-white" />
          </div>
          <div className="flex items-center justify-between gap-2">
            <button type="button" onClick={captureLocation} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.06] text-xs text-slate-200">
              <Crosshair className="w-3.5 h-3.5 text-emerald-400" /> Share GPS
            </button>
            <select aria-label="Initial availability" value={availability} onChange={(e) => setAvailability(e.target.value)} className="rounded-lg bg-[#0B1426] border border-white/[0.1] px-2.5 py-1.5 text-xs text-white">
              <option value="AVAILABLE">Available</option>
              <option value="BUSY">Busy</option>
              <option value="OFFLINE">Offline</option>
              <option value="UNAVAILABLE">Unavailable</option>
            </select>
          </div>
          <button type="submit" className="w-full py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold">
            Register Volunteer
          </button>
        </form>

        {/* Volunteers Directory & Eligible Requests */}
        <div className="lg:col-span-7 space-y-5">
          <div className="glass-panel rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-bold text-white">Registered Volunteers ({volunteers.length})</h3>
            <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
              {volunteers.map((v) => (
                <div
                  key={v.volunteer_id}
                  onClick={() => setSelectedVolId(v.volunteer_id)}
                  className={`p-3 rounded-xl border text-xs cursor-pointer flex flex-wrap items-center justify-between gap-2 ${
                    selectedVolId === v.volunteer_id
                      ? "bg-blue-600/15 border-blue-500/50"
                      : "bg-white/[0.03] border-white/[0.06]"
                  }`}
                >
                  <div>
                    <div className="font-bold text-white flex items-center gap-2">
                      {v.name} <span className="font-mono text-slate-400">{v.volunteer_id}</span>
                      {v.verified ? (
                        <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">Verified</span>
                      ) : (
                        <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px] font-bold">Unverified</span>
                      )}
                    </div>
                    <div className="text-slate-400">{(v.categories || []).join(", ")}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      aria-label={`Availability for ${v.name}`}
                      value={v.availability}
                      onClick={(e) => e.stopPropagation()}
                      onChange={async (e) => {
                        await api.updateVolunteer(v.volunteer_id, { availability: e.target.value });
                        loadVolunteers();
                      }}
                      className="rounded bg-[#0B1426] border border-white/[0.1] px-2 py-1 text-[11px] text-white"
                    >
                      <option value="AVAILABLE">Available</option>
                      <option value="BUSY">Busy</option>
                      <option value="OFFLINE">Offline</option>
                      <option value="UNAVAILABLE">Unavailable</option>
                    </select>
                    {!v.verified && canVerify && (
                      <button
                        type="button"
                        onClick={async (e) => {
                          e.stopPropagation();
                          await api.verifyVolunteer(v.volunteer_id);
                          loadVolunteers();
                        }}
                        className="px-2.5 py-1 rounded bg-emerald-600 text-white font-bold text-[11px]"
                      >
                        Verify
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="glass-panel rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              Eligible Assistance Requests {selectedVolId ? `for ${selectedVolId}` : ""}
            </h3>
            {eligibleRequests.length === 0 ? (
              <p className="text-xs text-slate-400">
                Select a verified volunteer to view eligible safe community assistance requests.
              </p>
            ) : (
              <div className="space-y-2">
                {eligibleRequests.map((req) => (
                  <div key={req.incident_id} className="p-3 rounded-xl bg-white/[0.03] border border-white/[0.07] text-xs flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-bold text-white">{req.incident_id}: {req.title}</div>
                      <div className="text-slate-400">Role: {req.safe_support_role} {req.distance_km !== null ? `• ${req.distance_km} km away` : ""}</div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={async () => {
                          await api.respondVolunteerTask(selectedVolId, req.incident_id, "ACCEPT");
                          loadVolunteers();
                        }}
                        className="px-2.5 py-1 rounded bg-emerald-600 text-white font-bold"
                      >
                        Accept
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await api.respondVolunteerTask(selectedVolId, req.incident_id, "COMPLETED");
                          loadVolunteers();
                        }}
                        className="px-2.5 py-1 rounded bg-blue-600 text-white font-bold"
                      >
                        Complete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
