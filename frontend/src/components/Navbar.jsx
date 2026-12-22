import React, { useEffect, useState } from "react";
import {
  Activity,
  BarChart3,
  Clock,
  Command,
  LogIn,
  LogOut,
  Radio,
  ShieldAlert,
  Siren,
  Truck,
  UserCheck,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";

const NAV_ITEMS = [
  { id: "command", label: "Command Centre", icon: Command },
  { id: "citizen", label: "Citizen Portal", icon: Siren },
  { id: "responder", label: "Responder", icon: Radio },
  { id: "resources", label: "Resources", icon: Truck },
  { id: "analytics", label: "Analytics", icon: BarChart3 },
];

export default function Navbar({ activeTab, onTabChange, onOpenAuth, systemHealth }) {
  const { user, logout } = useAuth();
  const [nowStr, setNowStr] = useState(() => new Date().toLocaleTimeString());

  useEffect(() => {
    const timer = setInterval(() => {
      setNowStr(new Date().toLocaleTimeString());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  return (
    <header className="bg-[#070D1B] border-b border-slate-800 sticky top-0 z-40">
      <div className="bg-amber-950/75 border-b border-amber-800/60 px-4 py-1.5 text-center text-xs text-amber-200">
        <strong>Hackathon Simulation Mode:</strong> Simulated resources &amp; OR-Tools recommendations require human approval. Does <strong>not</strong> dispatch real emergency services.
      </div>

      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-red-600 flex items-center justify-center shadow-lg shadow-red-900/40">
            <ShieldAlert className="w-6 h-6 text-white" aria-hidden="true" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-extrabold tracking-tight text-white">RAKSHA AI 2.0</h1>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-emerald-950 text-emerald-300 border border-emerald-800">
                <Activity className="w-3 h-3" aria-hidden="true" />
                {systemHealth?.ai_model_loaded ? "ML + OR-Tools Online" : "Connecting"}
              </span>
            </div>
            <p className="text-[11px] text-slate-400 flex items-center gap-2">
              <span>Intelligent Emergency Command &amp; Optimization</span>
              <span className="inline-flex items-center gap-1 font-mono text-slate-300">
                <Clock className="w-3 h-3" aria-hidden="true" />
                {nowStr}
              </span>
            </p>
          </div>
        </div>

        <nav aria-label="Primary navigation" className="flex flex-wrap items-center gap-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onTabChange(item.id)}
                aria-current={isActive ? "page" : undefined}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors min-h-[40px] ${
                  isActive
                    ? "bg-red-600 text-white shadow-sm"
                    : "text-slate-300 hover:bg-slate-800 hover:text-white"
                }`}
              >
                <Icon className="w-4 h-4" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2.5">
          {user ? (
            <div className="flex items-center gap-2.5">
              <div className="text-right hidden md:block">
                <p className="text-xs font-semibold text-white flex items-center justify-end gap-1">
                  <UserCheck className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                  {user.name}
                </p>
                <p className="text-[10px] uppercase tracking-wider text-sky-400 font-bold">
                  {user.role}
                </p>
              </div>
              <button
                type="button"
                onClick={logout}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 min-h-[38px]"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                Sign Out
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold bg-red-600 hover:bg-red-700 text-white shadow min-h-[40px]"
            >
              <LogIn className="w-4 h-4" aria-hidden="true" />
              Sign In
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
