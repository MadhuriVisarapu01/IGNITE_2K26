import React, { useState } from "react";
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  ChevronDown,
  Cpu,
  Crosshair,
  Image as ImageIcon,
  Loader2,
  MapPin,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
} from "lucide-react";
import CategoryBadge from "../components/CategoryBadge";
import PriorityBadge from "../components/PriorityBadge";
import { useAuth } from "../context/AuthContext";
import { auth, isFirebaseConfigured, storage } from "../config/firebase";
import { getDownloadURL, ref as storageRef, uploadBytes } from "firebase/storage";
import { api } from "../services/api";

const CONDITION_OPTIONS = [
  "Minor Injuries",
  "Serious Injuries",
  "Critical Condition",
  "Unconscious Person",
];

export default function CitizenPortal({ onIncidentCreated, onRequireAuth }) {
  const { user } = useAuth();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [peopleAffected, setPeopleAffected] = useState("1");
  const [incidentConditions, setIncidentConditions] = useState([]);
  const [conditionDropdownOpen, setConditionDropdownOpen] = useState(false);
  const [latitude, setLatitude] = useState("12.9716");
  const [longitude, setLongitude] = useState("77.5946");
  const [locationAddress, setLocationAddress] = useState("");
  const [reporterPhone, setReporterPhone] = useState("");
  const [categoryOverride, setCategoryOverride] = useState("");

  // Photo upload & Visual AI state
  const [photos, setPhotos] = useState([]); // { name, previewUrl, file }
  const [isDragging, setIsDragging] = useState(false);
  const [visualAnalysis, setVisualAnalysis] = useState(null);
  const [visionLoading, setVisionLoading] = useState(false);

  const [errors, setErrors] = useState({});
  const [gpsStatus, setGpsStatus] = useState("");
  const [preview, setPreview] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [confirmation, setConfirmation] = useState(null);

  const processFiles = async (fileList) => {
    const files = Array.from(fileList || []).slice(0, 4);
    if (!files.length) return;
    const mapped = files.map((file) => ({
      name: file.name,
      previewUrl: URL.createObjectURL(file),
      file,
    }));
    setPhotos((prev) => [...prev, ...mapped].slice(0, 4));

    setVisionLoading(true);
    setSubmitError("");
    try {
      const analysis = await api.analyzeImage(files[0]);
      setVisualAnalysis(analysis);
      if (!description.trim()) {
        setDescription(analysis.generated_description);
      }
      if (!title.trim()) {
        setTitle(`Reported ${analysis.suggested_category.toLowerCase()} emergency`);
      }
    } catch (err) {
      setSubmitError(err.message);
    } finally {
      setVisionLoading(false);
    }
  };

  const handlePhotoSelect = async (e) => {
    await processFiles(e.target.files);
  };

  const handleDrop = async (e) => {
    e.preventDefault();
    setIsDragging(false);
    await processFiles(e.dataTransfer.files);
  };

  const removePhoto = (index) => {
    setPhotos((prev) => prev.filter((_, idx) => idx !== index));
    if (photos.length <= 1) {
      setVisualAnalysis(null);
    }
  };

  const validateField = (field, value) => {
    const next = { ...errors };
    if (field === "title") {
      if (!value.trim() || value.trim().length < 3) {
        next.title = "Enter a brief incident title (at least 3 characters).";
      } else {
        delete next.title;
      }
    }
    if (field === "description") {
      if (!visualAnalysis && (!value.trim() || value.trim().length < 10)) {
        next.description = "Provide at least 10 characters or upload an emergency photograph.";
      } else {
        delete next.description;
      }
    }
    if (field === "peopleAffected") {
      const n = Number(value);
      if (!Number.isInteger(n) || n < 1) {
        next.peopleAffected = "Enter a positive whole number (minimum 1).";
      } else {
        delete next.peopleAffected;
      }
    }
    if (field === "latitude") {
      const lat = Number(value);
      if (Number.isNaN(lat) || lat < -90 || lat > 90) {
        next.latitude = "Latitude must be between -90 and 90.";
      } else {
        delete next.latitude;
      }
    }
    if (field === "longitude") {
      const lng = Number(value);
      if (Number.isNaN(lng) || lng < -180 || lng > 180) {
        next.longitude = "Longitude must be between -180 and 180.";
      } else {
        delete next.longitude;
      }
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleCaptureGPS = () => {
    if (!navigator.geolocation) {
      setGpsStatus("Geolocation is not supported by your browser.");
      return;
    }
    setGpsStatus("Acquiring GPS coordinates...");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLatitude(pos.coords.latitude.toFixed(6));
        setLongitude(pos.coords.longitude.toFixed(6));
        setGpsStatus(`GPS locked (±${Math.round(pos.coords.accuracy)}m accuracy)`);
      },
      () => {
        setGpsStatus("GPS permission denied or unavailable. Using editable coordinates.");
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handleAnalyzePreview = async () => {
    const text = description.trim() || visualAnalysis?.generated_description || "";
    if (text.length < 5) {
      validateField("description", description);
      return;
    }
    setPreviewLoading(true);
    setSubmitError("");
    try {
      const result = await api.classifyPreview(text);
      setPreview(result);
    } catch (err) {
      setSubmitError(err.message);
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitError("");

    const validTitle = validateField("title", title);
    const validDesc = validateField("description", description);
    const validPeople = validateField("peopleAffected", peopleAffected);
    const validLat = validateField("latitude", latitude);
    const validLng = validateField("longitude", longitude);

    if (!validTitle || !validDesc || !validPeople || !validLat || !validLng) return;

    if (!user) {
      onRequireAuth();
      return;
    }

    setSubmitting(true);
    try {
      let uploadedUrls = photos.map((p) => p.name);
      if (isFirebaseConfigured && storage && auth?.currentUser && photos.length > 0) {
        uploadedUrls = await Promise.all(
          photos.map(async (p) => {
            const path = `incident_photos/${auth.currentUser.uid}/${Date.now()}_${p.name}`;
            const ref = storageRef(storage, path);
            await uploadBytes(ref, p.file);
            return await getDownloadURL(ref);
          })
        );
      }

      const created = await api.createIncident({
        title: title.trim(),
        description: description.trim() || visualAnalysis?.generated_description || null,
        latitude: Number(latitude),
        longitude: Number(longitude),
        location_address: locationAddress.trim() || null,
        reporter_name: user.name,
        reporter_phone: reporterPhone.trim() || null,
        people_affected: Number(peopleAffected),
        incident_conditions: incidentConditions,
        category_override: categoryOverride || null,
        image_urls: uploadedUrls,
        visual_analysis: visualAnalysis,
        is_simulated: false,
      });
      setConfirmation(created);
      setPreview(created.ai_classification);
      setTitle("");
      setDescription("");
      setPeopleAffected("1");
      setIncidentConditions([]);
      setConditionDropdownOpen(false);
      setLocationAddress("");
      setReporterPhone("");
      setCategoryOverride("");
      setPhotos([]);
      setVisualAnalysis(null);
      if (onIncidentCreated) onIncidentCreated(created);
    } catch (err) {
      setSubmitError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left: Citizen Emergency Report Form */}
      <section className="lg:col-span-7 bg-white text-slate-900 rounded-2xl shadow-xl border border-slate-200 p-6 sm:p-8">
        <div className="mb-6">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-red-100 text-red-800 mb-2">
            Citizen Portal 2.0 • Visual AI Enabled
          </span>
          <h2 className="text-2xl font-bold text-slate-900">Report an Emergency</h2>
          <p className="text-sm text-slate-600 mt-1">
            Upload an emergency photograph for automatic AI description &amp; hazard detection, or enter details manually.
          </p>
        </div>

        {submitError && (
          <div role="alert" className="mb-5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800">
            {submitError}
          </div>
        )}

        {confirmation && (
          <div
            role="status"
            aria-live="polite"
            className="mb-6 p-4 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-950 space-y-2"
          >
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2 font-bold text-sm">
                <CheckCircle2 className="w-5 h-5 text-emerald-700" aria-hidden="true" />
                Emergency Submitted — ID: <span className="font-mono">{confirmation.incident_id}</span>
              </div>
              <PriorityBadge priority={confirmation.priority} />
            </div>
            <p className="text-xs text-emerald-900">
              Classified as <strong>{confirmation.category}</strong> ({Math.round(confirmation.ai_confidence * 100)}% confidence).{" "}
              {confirmation.potential_duplicate_of && (
                <span className="font-semibold text-amber-800">
                  Flagged as possible duplicate of {confirmation.potential_duplicate_of}.{" "}
                </span>
              )}
              OR-Tools optimization updated and queued for operator approval.
            </p>
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="space-y-5">
          {/* Emergency Photograph Upload */}
          <fieldset className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
            <legend className="text-xs font-bold uppercase tracking-wider text-slate-700 px-1 flex items-center gap-1.5">
              <Camera className="w-3.5 h-3.5 text-red-600" aria-hidden="true" />
              Emergency Photograph Upload (Optional)
            </legend>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              className={`p-4 rounded-xl border-2 border-dashed transition flex flex-wrap items-center justify-between gap-3 ${
                isDragging ? "border-red-500 bg-red-50" : "border-slate-300 bg-white"
              }`}
            >
              <div className="flex flex-wrap items-center gap-3">
                <label
                  htmlFor="inc-photos"
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer min-h-[44px]"
                >
                  <ImageIcon className="w-4 h-4 text-sky-400" aria-hidden="true" />
                  Upload Photos (JPEG / PNG / WEBP)
                </label>
                <span className="text-xs text-slate-500">or drag &amp; drop emergency photos here</span>
              </div>
              <input
                id="inc-photos"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                onChange={handlePhotoSelect}
                className="sr-only"
              />
              {visionLoading && (
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-700">
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  Analyzing photograph with Visual AI...
                </span>
              )}
            </div>

            {photos.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                {photos.map((photo, idx) => (
                  <div key={photo.previewUrl} className="relative rounded-lg overflow-hidden border border-slate-300 bg-white">
                    <img
                      src={photo.previewUrl}
                      alt={`Uploaded emergency preview ${idx + 1}`}
                      className="w-full h-24 object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => removePhoto(idx)}
                      aria-label={`Remove photo ${photo.name}`}
                      className="absolute top-1 right-1 p-1 rounded-full bg-slate-900/80 text-white hover:bg-red-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </fieldset>

          <div>
            <label htmlFor="inc-title" className="block text-sm font-semibold text-slate-800 mb-1.5">
              Incident Title <span aria-hidden="true" className="text-red-600">*</span>
            </label>
            <input
              id="inc-title"
              name="title"
              type="text"
              required
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (errors.title) validateField("title", e.target.value);
              }}
              onBlur={(e) => validateField("title", e.target.value)}
              aria-invalid={Boolean(errors.title)}
              placeholder="e.g., Multi-vehicle collision near outer ring road"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-3 text-sm text-slate-900 min-h-[48px]"
            />
            {errors.title && <p className="mt-1 text-xs text-red-700 font-medium">{errors.title}</p>}
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="inc-desc" className="block text-sm font-semibold text-slate-800">
                Incident Description {visualAnalysis ? "(AI Auto-Filled — Editable)" : "*"}
              </label>
              <button
                type="button"
                onClick={handleAnalyzePreview}
                disabled={previewLoading}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-700 hover:text-sky-900"
              >
                {previewLoading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Cpu className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                Preview AI Triage
              </button>
            </div>
            <textarea
              id="inc-desc"
              name="description"
              rows={3}
              value={description}
              onChange={(e) => {
                setDescription(e.target.value);
                if (errors.description) validateField("description", e.target.value);
              }}
              onBlur={(e) => validateField("description", e.target.value)}
              aria-invalid={Boolean(errors.description)}
              placeholder="Auto-generated when photo is uploaded, or describe the emergency manually..."
              className="w-full rounded-xl border border-slate-300 px-3.5 py-3 text-sm text-slate-900"
            />
            {errors.description && (
              <p className="mt-1 text-xs text-red-700 font-medium">{errors.description}</p>
            )}
          </div>

          <div>
            <label htmlFor="inc-people" className="block text-sm font-semibold text-slate-800 mb-1.5">
              How many people are affected? <span aria-hidden="true" className="text-red-600">*</span>
            </label>
            <input
              id="inc-people"
              name="people_affected"
              type="number"
              min={1}
              step={1}
              required
              value={peopleAffected}
              onChange={(e) => {
                setPeopleAffected(e.target.value);
                if (errors.peopleAffected) validateField("peopleAffected", e.target.value);
              }}
              onBlur={(e) => validateField("peopleAffected", e.target.value)}
              aria-invalid={Boolean(errors.peopleAffected)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-3 text-sm text-slate-900 min-h-[48px]"
            />
            {errors.peopleAffected && (
              <p className="mt-1 text-xs text-red-700 font-medium">{errors.peopleAffected}</p>
            )}
          </div>

          {/* Incident Condition (Optional) Multi-Select Dropdown */}
          <div className="relative">
            <label
              htmlFor="inc-conditions-btn"
              className="block text-sm font-semibold text-slate-800 mb-1.5"
            >
              Incident Condition (Optional)
            </label>
            <button
              id="inc-conditions-btn"
              type="button"
              aria-expanded={conditionDropdownOpen}
              onClick={() => setConditionDropdownOpen((o) => !o)}
              className="w-full flex items-center justify-between rounded-xl border border-slate-300 px-3.5 py-3 text-sm text-slate-900 bg-white min-h-[48px] text-left"
            >
              <span className={incidentConditions.length === 0 ? "text-slate-400" : "text-slate-900 font-medium"}>
                {incidentConditions.length === 0
                  ? "Select one or more conditions (optional)..."
                  : incidentConditions.join(", ")}
              </span>
              <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
            </button>

            {conditionDropdownOpen && (
              <div className="absolute z-30 mt-1.5 w-full rounded-xl border border-slate-200 bg-white shadow-xl p-2 space-y-1">
                {CONDITION_OPTIONS.map((opt) => {
                  const checked = incidentConditions.includes(opt);
                  return (
                    <label
                      key={opt}
                      className="flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-slate-50 cursor-pointer text-sm text-slate-800"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setIncidentConditions((prev) =>
                            checked ? prev.filter((c) => c !== opt) : [...prev, opt]
                          )
                        }
                        className="rounded border-slate-300 text-red-600 focus:ring-red-500"
                      />
                      <span>{opt}</span>
                    </label>
                  );
                })}
              </div>
            )}

            {incidentConditions.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mt-2">
                {incidentConditions.map((cond) => (
                  <span
                    key={cond}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-100 text-amber-900 border border-amber-300"
                  >
                    {cond}
                    <button
                      type="button"
                      onClick={() =>
                        setIncidentConditions((prev) => prev.filter((c) => c !== cond))
                      }
                      aria-label={`Remove ${cond}`}
                      className="ml-0.5 text-amber-700 hover:text-red-700 font-bold"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Optional Category Override */}
          <div>
            <label htmlFor="inc-cat-override" className="block text-xs font-semibold text-slate-700 mb-1">
              Category Suggestion / Manual Override (Optional)
            </label>
            <select
              id="inc-cat-override"
              value={categoryOverride}
              onChange={(e) => setCategoryOverride(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm bg-white min-h-[44px]"
            >
              <option value="">Auto-detect with AI Engine</option>
              <option value="accident">Accident</option>
              <option value="fire">Fire</option>
              <option value="medical">Medical</option>
              <option value="traffic">Traffic</option>
              <option value="flood">Flood</option>
            </select>
          </div>

          {/* GPS Location Capture */}
          <fieldset className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
            <legend className="text-xs font-bold uppercase tracking-wider text-slate-700 px-1">
              GPS Location Capture
            </legend>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleCaptureGPS}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold min-h-[44px]"
              >
                <Crosshair className="w-4 h-4 text-red-400" aria-hidden="true" />
                Capture My GPS Location
              </button>
              {gpsStatus && (
                <span className="text-xs font-medium text-slate-700 flex items-center gap-1" role="status">
                  <MapPin className="w-3.5 h-3.5 text-red-600" aria-hidden="true" />
                  {gpsStatus}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="inc-lat" className="block text-xs font-semibold text-slate-700 mb-1">
                  Latitude
                </label>
                <input
                  id="inc-lat"
                  type="text"
                  inputMode="decimal"
                  required
                  value={latitude}
                  onChange={(e) => setLatitude(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono bg-white min-h-[44px]"
                />
              </div>
              <div>
                <label htmlFor="inc-lng" className="block text-xs font-semibold text-slate-700 mb-1">
                  Longitude
                </label>
                <input
                  id="inc-lng"
                  type="text"
                  inputMode="decimal"
                  required
                  value={longitude}
                  onChange={(e) => setLongitude(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono bg-white min-h-[44px]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="inc-addr" className="block text-xs font-semibold text-slate-700 mb-1">
                  Landmark / Address (Optional)
                </label>
                <input
                  id="inc-addr"
                  type="text"
                  value={locationAddress}
                  onChange={(e) => setLocationAddress(e.target.value)}
                  placeholder="Near Metro Gate 2"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white min-h-[44px]"
                />
              </div>
              <div>
                <label htmlFor="inc-phone" className="block text-xs font-semibold text-slate-700 mb-1">
                  Contact Phone (Optional)
                </label>
                <input
                  id="inc-phone"
                  type="tel"
                  value={reporterPhone}
                  onChange={(e) => setReporterPhone(e.target.value)}
                  placeholder="+91-98000-00000"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white min-h-[44px]"
                />
              </div>
            </div>
          </fieldset>

          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-2 py-3.5 px-6 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white font-bold text-base shadow-lg shadow-red-600/25 min-h-[52px]"
          >
            {submitting ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5" />}
            {submitting
              ? "Running AI Triage & OR-Tools..."
              : user
              ? "Confirm & Submit Emergency Report"
              : "Sign In & Submit Emergency"}
          </button>
        </form>
      </section>

      {/* Right: Visual AI + NLP Classification Intelligence */}
      <aside className="lg:col-span-5 space-y-5">
        {/* Visual AI Card */}
        <div className="bg-white text-slate-900 rounded-2xl shadow-xl border border-slate-200 p-6 space-y-3">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-red-600" aria-hidden="true" />
            <h3 className="text-lg font-bold">Visual AI Intelligence</h3>
          </div>
          {visualAnalysis ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div>
                  <p className="text-[11px] font-bold uppercase text-slate-500">Suggested Category</p>
                  <div className="mt-1">
                    <CategoryBadge category={visualAnalysis.suggested_category.toLowerCase()} />
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-[11px] font-bold uppercase text-slate-500">Visual Confidence</p>
                  <p className="text-xl font-extrabold">{Math.round(visualAnalysis.confidence * 100)}%</p>
                </div>
              </div>

              <div>
                <p className="text-xs font-bold text-slate-700 mb-1">Visible Indicators:</p>
                <ul className="list-disc list-inside text-xs text-slate-700 space-y-1">
                  {visualAnalysis.visible_indicators.map((ind) => (
                    <li key={ind}>{ind}</li>
                  ))}
                </ul>
              </div>

              <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-xs text-amber-900 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" aria-hidden="true" />
                <div>
                  <strong>Human Verification Required: YES.</strong> {visualAnalysis.uncertainty_note}
                </div>
              </div>
            </div>
          ) : (
            <p className="text-xs text-slate-500 p-4 rounded-xl border border-dashed border-slate-300 text-center">
              Upload an emergency photograph to detect fire, smoke, flooding, or road collision indicators automatically.
            </p>
          )}
        </div>

        {/* NLP Classification Card */}
        <div className="bg-white text-slate-900 rounded-2xl shadow-xl border border-slate-200 p-6 space-y-3">
          <div className="flex items-center gap-2">
            <Cpu className="w-5 h-5 text-red-600" aria-hidden="true" />
            <h3 className="text-lg font-bold">NLP Classification Engine</h3>
          </div>
          {preview ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200">
                <CategoryBadge category={preview.predicted_category} />
                <span className="text-xl font-extrabold">{Math.round(preview.confidence * 100)}%</span>
              </div>
              {preview.human_review_recommended ? (
                <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-300 text-xs text-amber-900 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  {preview.review_reason}
                </div>
              ) : (
                <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  High-confidence NLP triage.
                </div>
              )}
            </div>
          ) : (
            <p className="text-xs text-slate-500 p-4 rounded-xl border border-dashed border-slate-300 text-center">
              Click <strong>Preview AI Triage</strong> or submit to inspect TF-IDF + Logistic Regression confidence scores.
            </p>
          )}
        </div>
      </aside>
    </div>
  );
}
