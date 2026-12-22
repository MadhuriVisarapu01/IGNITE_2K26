import React, { useEffect, useState } from "react";
import {
  Activity,
  BarChart3,
  Bell,
  Clock,
  Command,
  LogIn,
  LogOut,
  Menu,
  Radio,
  ShieldAlert,
  Siren,
  Truck,
  UserCheck,
  X,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";

const NAV_ITEMS = [
  { id: "command", label: "Command Centre", icon: Command },
  { id: "citizen", label: "Citizen Portal", icon: Siren },
  { id: "responder", label: "Responder", icon: Radio },
  { id: "resources", label: "Resources", icon: Truck },
  { id: "analytics", label: "Analytics", icon: BarChart3 },
];

export default function Navbar({
  activeTab,
  onTabChange,
  onOpenAuth,
  systemHealth,
  notificationCount = 0,
}) {
  const { user, logout } = useAuth();
  const [nowStr, setNowStr] = useState(() => new Date().toLocaleTimeString());
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => {
      setNowStr(new Date().toLocaleTimeString());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const handleNav = (id) => {
    onTabChange(id);
    setMobileOpen(false);
  };

  return (
    <header className="bg-[#080F1F]/95 backdrop-blur border-b border-slate-800 sticky top-0 z-40">
      <div className="bg-amber-950/70 border-b border-amber-800/50 px-4 py-1 text-center text-[11px] text-amber-200">
        <strong>Hackathon Simulation Mode:</strong> Simulated resources &amp; OR-Tools recommendations require human approval. Does <strong>not</strong> dispatch real emergency services.
      </div>

      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        {/* LEFT: Logo & ML Status */}
        <div className="flex items-center gap-3 shrink-0">
          <div className="w-9 h-9 rounded-lg bg-red-600 flex items-center justify-center shadow-lg shadow-red-600/30">
            <ShieldAlert className="w-5 h-5 text-white" aria-hidden="true" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base font-extrabold tracking-tight text-white">RAKSHA AI 2.0</h1>
              <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                <Activity className="w-3 h-3" aria-hidden="true" />
                {systemHealth?.ai_model_loaded ? "ML + OR-Tools Online" : "Connecting"}
              </span>
            </div>
            <p className="text-[11px] text-slate-400 hidden sm:block">
              Emergency Command &amp; Optimization
            </p>
          </div>
        </div>

        {/* CENTRE: Horizontal Navigation (Desktop) */}
        <nav aria-label="Primary navigation" className="hidden lg:flex items-center gap-1 bg-[#111C30] p-1 rounded-xl border border-slate-800">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                aria-current={isActive ? "page" : undefined}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  isActive
                    ? "bg-red-600 text-white shadow-sm"
                    : "text-slate-300 hover:bg-slate-800/80 hover:text-white"
                }`}
              >
                <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* RIGHT: Time, Notifications, Profile, Auth */}
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="hidden md:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#111C30] border border-slate-800 text-xs font-mono text-slate-300">
            <Clock className="w-3.5 h-3.5 text-blue-400" aria-hidden="true" />
            <span>{nowStr}</span>
          </div>

          <button
            type="button"
            onClick={() => handleNav("command")}
            aria-label={`System notifications (${notificationCount})`}
            className="relative p-2 rounded-lg bg-[#111C30] border border-slate-800 text-slate-300 hover:text-white hover:border-slate-700"
          >
            <Bell className="w-4 h-4" aria-hidden="true" />
            {notificationCount > 0 && (
              <span className="absolute -top-1 -right-1 px-1.5 min-w-[18px] h-[18px] rounded-full bg-red-600 text-[10px] font-bold text-white flex items-center justify-center">
                {notificationCount > 9 ? "9+" : notificationCount}
              </span>
            )}
          </button>

          {user ? (
            <div className="flex items-center gap-2">
              <div className="hidden sm:block text-right">
                <p className="text-xs font-semibold text-white flex items-center justify-end gap-1">
                  <UserCheck className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                  {user.name}
                </p>
                <p className="text-[10px] uppercase tracking-wider text-blue-400 font-bold">
                  {user.role}
                </p>
              </div>
              <button
                type="button"
                onClick={logout}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#111C30] hover:bg-slate-800 text-slate-200 border border-slate-700"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Sign Out</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold bg-red-600 hover:bg-red-700 text-white shadow"
            >
              <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
              Sign In
            </button>
          )}

          {/* Mobile Menu Toggle */}
          <button
            type="button"
            onClick={() => setMobileOpen(!mobileOpen)}
            aria-label="Toggle navigation menu"
            aria-expanded={mobileOpen}
            className="lg:hidden p-2 rounded-lg bg-[#111C30] border border-slate-800 text-slate-200"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Collapsible Mobile Navigation */}
      {mobileOpen && (
        <nav aria-label="Mobile navigation" className="lg:hidden px-4 pb-3 pt-1 border-t border-slate-800 bg-[#0B1426] flex flex-col gap-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`flex items-center gap-2 px-3 py-2.5 rounded-lg text-sm font-semibold ${
                  isActive ? "bg-red-600 text-white" : "text-slate-300 hover:bg-slate-800"
                }`}
              >
                <Icon className="w-4 h-4" aria-hidden="true" />
                {item.label}
              </button>
            );
          })}
        </nav>
      )}
    </header>
  );
}
