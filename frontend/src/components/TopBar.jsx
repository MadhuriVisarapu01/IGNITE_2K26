import React, { useEffect, useState } from "react";
import { Bell, Clock, LogIn, LogOut, Menu, UserCheck } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { SIDEBAR_ITEMS } from "./Sidebar";

export default function TopBar({
  activeTab,
  onOpenMobile,
  onOpenAuth,
  notifications = [],
}) {
  const { user, logout } = useAuth();
  const [nowStr, setNowStr] = useState(() => new Date().toLocaleTimeString());
  const [bellOpen, setBellOpen] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => setNowStr(new Date().toLocaleTimeString()), 1000);
    return () => clearInterval(timer);
  }, []);

  const currentMeta = SIDEBAR_ITEMS.find((i) => i.id === activeTab) || SIDEBAR_ITEMS[0];

  return (
    <header className="sticky top-0 z-30 bg-[#060B17]/85 backdrop-blur-xl border-b border-white/[0.07]">
      <div className="bg-amber-950/60 border-b border-amber-700/30 px-4 py-1 text-center text-[11px] text-amber-200">
        <strong>Hackathon Simulation Mode:</strong> Simulated responders &amp; OR-Tools recommendations require human approval. Does <strong>not</strong> dispatch real emergency services.
      </div>

      <div className="px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onOpenMobile}
            aria-label="Open navigation menu"
            className="lg:hidden p-2 rounded-lg bg-white/[0.05] border border-white/[0.08] text-slate-200"
          >
            <Menu className="w-4 h-4" />
          </button>
          <div>
            <h2 className="text-sm sm:text-base font-bold text-white tracking-tight">
              {currentMeta.label}
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/[0.04] border border-white/[0.07] text-xs font-mono text-slate-300">
            <Clock className="w-3.5 h-3.5 text-blue-400" aria-hidden="true" />
            <span>{nowStr}</span>
          </div>

          <div className="relative">
            <button
              type="button"
              onClick={() => setBellOpen(!bellOpen)}
              aria-label={`Notifications (${notifications.length})`}
              aria-expanded={bellOpen}
              className="relative p-2 rounded-lg bg-white/[0.04] border border-white/[0.07] text-slate-300 hover:text-white"
            >
              <Bell className="w-4 h-4" />
              {notifications.length > 0 && (
                <span className="absolute -top-1 -right-1 px-1.5 min-w-[17px] h-[17px] rounded-full bg-red-600 text-[10px] font-bold text-white flex items-center justify-center">
                  {notifications.length > 9 ? "9+" : notifications.length}
                </span>
              )}
            </button>

            {bellOpen && (
              <div className="absolute right-0 mt-2 w-80 max-h-96 overflow-y-auto rounded-2xl bg-[#0B1426] border border-white/[0.12] shadow-2xl p-3 space-y-2 z-50">
                <div className="flex items-center justify-between px-1 pb-1 border-b border-white/[0.08]">
                  <span className="text-xs font-bold text-white">Notifications ({notifications.length})</span>
                  <button
                    type="button"
                    onClick={() => setBellOpen(false)}
                    className="text-[11px] text-slate-400 hover:text-white"
                  >
                    Close
                  </button>
                </div>
                {notifications.length === 0 ? (
                  <p className="text-xs text-slate-400 py-4 text-center">No notifications yet.</p>
                ) : (
                  notifications.slice(0, 12).map((n) => (
                    <div
                      key={n.id}
                      className="p-2.5 rounded-xl bg-white/[0.04] border border-white/[0.06] text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-white">{n.title}</span>
                        <span className="text-[10px] font-mono text-slate-400">
                          {n.created_at ? new Date(n.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : ""}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-300">{n.message}</p>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>

          {user ? (
            <div className="flex items-center gap-2 pl-1">
              <div className="hidden md:block text-right">
                <p className="text-xs font-semibold text-white flex items-center justify-end gap-1">
                  <UserCheck className="w-3.5 h-3.5 text-emerald-400" />
                  {user.name}
                </p>
                <p className="text-[10px] uppercase tracking-wider text-blue-400 font-bold">
                  {user.role}
                </p>
              </div>
              <button
                type="button"
                onClick={logout}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white/[0.05] hover:bg-white/[0.1] text-slate-200 border border-white/[0.08]"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Sign Out</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold bg-red-600 hover:bg-red-700 text-white shadow"
            >
              <LogIn className="w-3.5 h-3.5" />
              Sign In
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
