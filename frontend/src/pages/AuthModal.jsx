import React, { useState } from "react";
import { Shield, User, Users, X } from "lucide-react";
import { useAuth } from "../context/AuthContext";

export default function AuthModal({ isOpen, onClose }) {
  const { loginDemo, loginFirebase, loginWithGoogle, isFirebaseConfigured } = useAuth();
  const [mode, setMode] = useState(isFirebaseConfigured ? "firebase" : "demo");
  const [role, setRole] = useState("citizen");
  const [name, setName] = useState("Aarav Citizen");
  const [email, setEmail] = useState("citizen@raksha.local");
  const [password, setPassword] = useState("");
  const [isSignUp, setIsSignUp] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  if (!isOpen) return null;

  const handleRolePreset = (selectedRole) => {
    setRole(selectedRole);
    if (selectedRole === "responder") {
      setName("Unit Alpha-1 (Simulated)");
      setEmail("responder@raksha.local");
    } else {
      setName("Aarav Citizen");
      setEmail("citizen@raksha.local");
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      if (mode === "firebase") {
        await loginFirebase({ email, password, isSignUp });
      } else {
        await loginDemo({ email, name, role });
      }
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
      aria-labelledby="auth-modal-title"
    >
      <div className="bg-white text-slate-900 rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full p-6">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Shield className="w-5 h-5 text-red-600" aria-hidden="true" />
            <h2 id="auth-modal-title" className="text-lg font-bold">
              Sign In to RAKSHA AI
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign in dialog"
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {isFirebaseConfigured && (
          <div className="flex rounded-lg bg-slate-100 p-1 mb-4">
            <button
              type="button"
              onClick={() => setMode("demo")}
              className={`flex-1 py-2 text-xs font-semibold rounded-md ${
                mode === "demo" ? "bg-white shadow text-slate-900" : "text-slate-600"
              }`}
            >
              Hackathon Role Access
            </button>
            <button
              type="button"
              onClick={() => setMode("firebase")}
              className={`flex-1 py-2 text-xs font-semibold rounded-md ${
                mode === "firebase" ? "bg-white shadow text-slate-900" : "text-slate-600"
              }`}
            >
              Firebase Auth
            </button>
          </div>
        )}

        {error && (
          <div role="alert" className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === "demo" ? (
            <>
              <fieldset>
                <legend className="text-xs font-bold uppercase tracking-wider text-slate-600 mb-2">
                  Select Role
                </legend>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => handleRolePreset("citizen")}
                    className={`p-3 rounded-xl border text-left transition ${
                      role === "citizen"
                        ? "border-red-600 bg-red-50 text-red-900"
                        : "border-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    <User className="w-4 h-4 mb-1" aria-hidden="true" />
                    <div className="text-sm font-bold">Citizen</div>
                    <div className="text-[11px] text-slate-600">Report emergencies</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRolePreset("responder")}
                    className={`p-3 rounded-xl border text-left transition ${
                      role === "responder"
                        ? "border-red-600 bg-red-50 text-red-900"
                        : "border-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    <Users className="w-4 h-4 mb-1" aria-hidden="true" />
                    <div className="text-sm font-bold">Responder</div>
                    <div className="text-[11px] text-slate-600">Simulated dispatch</div>
                  </button>
                </div>
              </fieldset>

              <div>
                <label htmlFor="auth-name" className="block text-xs font-semibold text-slate-700 mb-1">
                  Display Name
                </label>
                <input
                  id="auth-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm min-h-[44px]"
                />
              </div>

              <div>
                <label htmlFor="auth-email" className="block text-xs font-semibold text-slate-700 mb-1">
                  Email Address
                </label>
                <input
                  id="auth-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm min-h-[44px]"
                />
              </div>
            </>
          ) : (
            <>
              <div>
                <label htmlFor="fb-email" className="block text-xs font-semibold text-slate-700 mb-1">
                  Email
                </label>
                <input
                  id="fb-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm min-h-[44px]"
                />
              </div>
              <div>
                <label htmlFor="fb-password" className="block text-xs font-semibold text-slate-700 mb-1">
                  Password
                </label>
                <input
                  id="fb-password"
                  type="password"
                  autoComplete={isSignUp ? "new-password" : "current-password"}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm min-h-[44px]"
                />
              </div>
              <button
                type="button"
                onClick={() => setIsSignUp(!isSignUp)}
                className="text-xs font-semibold text-sky-700 hover:underline"
              >
                {isSignUp ? "Already have an account? Sign in" : "Need an account? Create one"}
              </button>
            </>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 rounded-lg bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white font-bold text-sm min-h-[48px]"
          >
            {submitting ? "Signing In..." : "Continue"}
          </button>

          {mode === "firebase" && isFirebaseConfigured && (
            <button
              type="button"
              disabled={submitting}
              onClick={async () => {
                setError("");
                setSubmitting(true);
                try {
                  await loginWithGoogle();
                  onClose();
                } catch (err) {
                  setError(err.message);
                } finally {
                  setSubmitting(false);
                }
              }}
              className="w-full py-2.5 rounded-lg border border-slate-300 hover:bg-slate-50 text-slate-800 font-semibold text-sm"
            >
              Continue with Google
            </button>
          )}
        </form>
      </div>
    </div>
  );
}
