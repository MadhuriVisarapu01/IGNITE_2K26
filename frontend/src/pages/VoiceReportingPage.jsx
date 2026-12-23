import React, { useRef, useState } from "react";
import { CheckCircle2, ChevronDown, Crosshair, Globe, Mic, MicOff, Send, Sparkles } from "lucide-react";
import CategoryBadge from "../components/CategoryBadge";
import { useAuth } from "../context/AuthContext";
import { api } from "../services/api";

const LANGUAGES = [
  { code: "te-IN", label: "Telugu (తెలుగు)" },
  { code: "hi-IN", label: "Hindi (हिन्दी)" },
  { code: "en-IN", label: "English (India)" },
];

const CONDITION_OPTIONS = [
  "Minor Injuries",
  "Serious Injuries",
  "Critical Condition",
  "Unconscious Person",
];

export default function VoiceReportingPage({ onIncidentCreated, onRequireAuth }) {
  const { user } = useAuth();
  const [language, setLanguage] = useState("te-IN");
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [peopleAffected, setPeopleAffected] = useState("1");
  const [incidentConditions, setIncidentConditions] = useState([]);
  const [conditionOpen, setConditionOpen] = useState(false);
  const [category, setCategory] = useState("accident");
  const [interpreted, setInterpreted] = useState(null);
  const [latitude, setLatitude] = useState("18.1067");
  const [longitude, setLongitude] = useState("83.3956");
  const [statusMsg, setStatusMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [confirmedId, setConfirmedId] = useState("");
  const recognitionRef = useRef(null);

  const toggleMic = () => {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      setErrorMsg("Web Speech API is not supported in this browser. You can type or paste voice text below.");
      return;
    }

    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }

    setErrorMsg("");
    const rec = new SpeechRec();
    rec.lang = language;
    rec.interimResults = true;
    rec.continuous = false;

    rec.onresult = (event) => {
      const text = Array.from(event.results)
        .map((r) => r[0].transcript)
        .join(" ");
      setTranscript(text);
    };
    rec.onerror = () => {
      setListening(false);
      setErrorMsg("Microphone permission denied or speech capture error.");
    };
    rec.onend = () => setListening(false);

    recognitionRef.current = rec;
    setListening(true);
    rec.start();
  };

  const handleInterpret = async () => {
    if (!transcript.trim() || transcript.trim().length < 3) {
      setErrorMsg("Speak or enter an emergency phrase first.");
      return;
    }
    setErrorMsg("");
    try {
      const res = await api.interpretVoice(transcript, language);
      setInterpreted(res);
      setTitle(res.generated_title);
      setDescription(res.generated_description);
      setCategory(res.predicted_category);
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  const captureGps = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLatitude(pos.coords.latitude.toFixed(6));
        setLongitude(pos.coords.longitude.toFixed(6));
        setStatusMsg("GPS coordinates captured.");
      },
      () => setErrorMsg("GPS permission denied.")
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    const ppl = Number(peopleAffected);
    if (!Number.isInteger(ppl) || ppl < 1) {
      setErrorMsg("How many people are affected? Enter a positive whole number (minimum 1).");
      return;
    }
    setErrorMsg("");
    setSubmitting(true);
    try {
      const created = await api.createIncident({
        title: title.trim(),
        description: description.trim(),
        latitude: Number(latitude),
        longitude: Number(longitude),
        location_address: interpreted?.extracted_location || null,
        people_affected: ppl,
        incident_conditions: incidentConditions,
        category_override: category,
        reporter_name: user.name,
      });
      setConfirmedId(created.incident_id);
      if (onIncidentCreated) onIncidentCreated(created);
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 animate-page-enter">
      <section className="lg:col-span-7 glass-panel rounded-2xl p-6 space-y-5">
        <div>
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <Mic className="w-5 h-5 text-red-500" />
            Multilingual Voice Emergency Reporting
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Speak in Telugu, Hindi, or English. AI converts speech into a structured emergency report for your confirmation.
          </p>
        </div>

        {errorMsg && <div role="alert" className="p-3 rounded-xl bg-red-950/80 border border-red-700 text-xs text-red-200">{errorMsg}</div>}
        {confirmedId && (
          <div role="status" className="p-3 rounded-xl bg-emerald-950/70 border border-emerald-600 text-xs text-emerald-200 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            Voice Emergency Submitted! Incident ID: <strong className="font-mono">{confirmedId}</strong>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <Globe className="w-4 h-4 text-blue-400" />
            <select
              aria-label="Select voice language"
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              className="rounded-xl bg-[#0B1426] border border-white/[0.1] px-3 py-2 text-xs text-white"
            >
              {LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>{l.label}</option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={toggleMic}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold shadow ${
              listening ? "bg-red-600 animate-pulse text-white" : "bg-red-600 hover:bg-red-700 text-white"
            }`}
          >
            {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            {listening ? "Stop Recording" : "Start Voice Capture"}
          </button>

          <button
            type="button"
            onClick={() => setTranscript("Vizianagaram lo oka road accident jarigindi.")}
            className="px-3 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] text-xs text-slate-300"
          >
            Try Telugu Sample
          </button>
        </div>

        <div className="space-y-2">
          <label htmlFor="voice-transcript" className="block text-xs font-semibold text-slate-300">
            Captured / Editable Voice Transcript
          </label>
          <textarea
            id="voice-transcript"
            rows={2}
            value={transcript}
            onChange={(e) => setTranscript(e.target.value)}
            placeholder="e.g., Vizianagaram lo oka road accident jarigindi."
            className="w-full rounded-xl bg-[#0B1426] border border-white/[0.1] px-3.5 py-2.5 text-sm text-white"
          />
          <button
            type="button"
            onClick={handleInterpret}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold"
          >
            <Sparkles className="w-3.5 h-3.5" /> Generate Structured Report
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3 pt-3 border-t border-white/[0.08]">
          <div>
            <label htmlFor="vr-title" className="block text-xs font-semibold text-slate-300 mb-1">Generated Title</label>
            <input
              id="vr-title"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-xl bg-[#0B1426] border border-white/[0.1] px-3 py-2 text-sm text-white"
            />
          </div>
          <div>
            <label htmlFor="vr-desc" className="block text-xs font-semibold text-slate-300 mb-1">Generated Emergency Description (Editable)</label>
            <textarea
              id="vr-desc"
              required
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-xl bg-[#0B1426] border border-white/[0.1] px-3 py-2 text-sm text-white"
            />
          </div>
          <div>
            <label htmlFor="vr-people" className="block text-xs font-semibold text-slate-300 mb-1">
              How many people are affected? <span className="text-red-400">*</span>
            </label>
            <input
              id="vr-people"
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
            <label htmlFor="vr-cond-btn" className="block text-xs font-semibold text-slate-300 mb-1">
              Incident Condition (Optional)
            </label>
            <button
              id="vr-cond-btn"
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
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="vr-cat" className="block text-xs font-semibold text-slate-300 mb-1">Category</label>
              <select
                id="vr-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-xl bg-[#0B1426] border border-white/[0.1] px-3 py-2 text-xs text-white"
              >
                <option value="accident">Accident</option>
                <option value="fire">Fire</option>
                <option value="medical">Medical</option>
                <option value="traffic">Traffic</option>
                <option value="flood">Flood</option>
              </select>
            </div>
            <div>
              <label htmlFor="vr-lat" className="block text-xs font-semibold text-slate-300 mb-1">Latitude</label>
              <input id="vr-lat" value={latitude} onChange={(e) => setLatitude(e.target.value)} className="w-full rounded-xl bg-[#0B1426] border border-white/[0.1] px-3 py-2 text-xs font-mono text-white" />
            </div>
            <div>
              <label htmlFor="vr-lng" className="block text-xs font-semibold text-slate-300 mb-1">Longitude</label>
              <input id="vr-lng" value={longitude} onChange={(e) => setLongitude(e.target.value)} className="w-full rounded-xl bg-[#0B1426] border border-white/[0.1] px-3 py-2 text-xs font-mono text-white" />
            </div>
          </div>
          <div className="flex items-center gap-3">
            <button type="button" onClick={captureGps} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/[0.06] text-xs text-slate-200">
              <Crosshair className="w-3.5 h-3.5 text-red-400" /> Capture GPS
            </button>
            {statusMsg && <span className="text-xs text-emerald-400">{statusMsg}</span>}
          </div>
          <button
            type="submit"
            disabled={submitting || !title || !description}
            className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-sm font-bold"
          >
            <Send className="w-4 h-4" /> {submitting ? "Submitting..." : "Confirm & Submit Voice Emergency"}
          </button>
        </form>
      </section>

      <aside className="lg:col-span-5 glass-panel rounded-2xl p-6 space-y-4">
        <h3 className="text-sm font-bold text-white">Extracted Voice Intelligence</h3>
        {interpreted ? (
          <div className="space-y-3 text-xs">
            <div className="flex items-center justify-between p-3 rounded-xl bg-white/[0.03] border border-white/[0.07]">
              <CategoryBadge category={interpreted.predicted_category} />
              <span className="font-mono font-bold text-blue-400">{Math.round(interpreted.confidence * 100)}% confidence</span>
            </div>
            <div className="p-3 rounded-xl bg-white/[0.03] border border-white/[0.07]">
              <span className="text-slate-400 block">Extracted Location</span>
              <strong className="text-white">{interpreted.extracted_location || "Not mentioned in speech"}</strong>
            </div>
            <div className="p-3 rounded-xl bg-white/[0.03] border border-white/[0.07]">
              <span className="text-slate-400 block">Detected Emergency Cues</span>
              <span className="text-slate-200">{interpreted.extracted_entities.join(", ") || "General emergency context"}</span>
            </div>
          </div>
        ) : (
          <p className="text-xs text-slate-400">Record or enter a Telugu, Hindi, or English voice transcript and click Generate Structured Report.</p>
        )}
      </aside>
    </div>
  );
}
