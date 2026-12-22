import React from "react";
import {
  BarChart3,
  ChevronLeft,
  ChevronRight,
  CloudOff,
  Copy,
  Cpu,
  Gauge,
  LayoutDashboard,
  Map,
  Mic,
  Radio,
  Settings,
  ShieldAlert,
  Siren,
  Sparkles,
  Truck,
  Users,
  WifiOff,
  X,
} from "lucide-react";

export const SIDEBAR_ITEMS = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "reports", label: "Emergency Reports", icon: Siren },
  { id: "voice", label: "Voice Reporting", icon: Mic },
  { id: "duplicates", label: "Duplicate Detection", icon: Copy },
  { id: "community", label: "Community Network", icon: Users },
  { id: "offline", label: "Offline Reports", icon: CloudOff },
  { id: "performance", label: "Performance Intelligence", icon: Gauge },
  { id: "map", label: "Live Operations Map", icon: Map },
  { id: "ai", label: "AI Intelligence", icon: BrainIcon },
  { id: "resources", label: "Resource Management", icon: Truck },
  { id: "optimization", label: "Optimization Engine", icon: Sparkles },
  { id: "responder", label: "Responder Management", icon: Radio },
  { id: "analytics", label: "Analytics", icon: BarChart3 },
  { id: "settings", label: "Settings", icon: Settings },
];

function BrainIcon(props) {
  return <Cpu {...props} />;
}

export const CITIZEN_ALLOWED_TABS = new Set(["reports", "voice", "offline"]);

export default function Sidebar({
  activeTab,
  onTabChange,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  connectionStatus,
  aiOnline,
  userRole = null,
}) {
  const handleSelect = (id) => {
    onTabChange(id);
    if (onCloseMobile) onCloseMobile();
  };

  const visibleItems =
    userRole === "citizen"
      ? SIDEBAR_ITEMS.filter((item) => CITIZEN_ALLOWED_TABS.has(item.id))
      : userRole === "responder" || userRole === "admin"
      ? SIDEBAR_ITEMS.filter((item) => !CITIZEN_ALLOWED_TABS.has(item.id))
      : SIDEBAR_ITEMS;

  return (
    <>
      {/* Mobile Backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm lg:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      <aside
        aria-label="Command Centre Sidebar"
        className={`fixed lg:sticky top-0 left-0 z-50 h-screen flex flex-col bg-[#080F20]/95 backdrop-blur-xl border-r border-white/[0.08] transition-all duration-300 ${
          collapsed ? "lg:w-20" : "lg:w-64"
        } ${mobileOpen ? "translate-x-0 w-64" : "-translate-x-full lg:translate-x-0"}`}
      >
        {/* Brand Header */}
        <div className="h-16 px-4 flex items-center justify-between border-b border-white/[0.07]">
          <div className="flex items-center gap-3 overflow-hidden">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-red-600 to-rose-700 flex items-center justify-center shadow-lg shadow-red-600/30 shrink-0">
              <ShieldAlert className="w-5 h-5 text-white" aria-hidden="true" />
            </div>
            {!collapsed && (
              <div className="truncate">
                <div className="text-sm font-extrabold tracking-tight text-white">RAKSHA AI</div>
                <div className="text-[10px] font-semibold uppercase tracking-widest text-blue-400">
                  Command 2.0
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="hidden lg:flex p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06]"
          >
            {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation drawer"
            className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {visibleItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                title={collapsed ? item.label : undefined}
                aria-current={isActive ? "page" : undefined}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-semibold transition-all ${
                  isActive
                    ? "bg-gradient-to-r from-red-600/90 to-rose-600/80 text-white shadow-md shadow-red-900/30"
                    : "text-slate-400 hover:text-white hover:bg-white/[0.05]"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}
        </nav>

        {/* System Connection Status Footer */}
        <div className="p-3 border-t border-white/[0.07] space-y-2">
          <div
            className={`flex items-center gap-2.5 px-3 py-2 rounded-xl border text-[11px] ${
              connectionStatus === "Connected"
                ? "bg-emerald-500/10 border-emerald-500/25 text-emerald-300"
                : "bg-red-500/10 border-red-500/25 text-red-300"
            }`}
          >
            {connectionStatus === "Connected" ? (
              <span className="relative flex h-2.5 w-2.5 shrink-0">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500" />
              </span>
            ) : (
              <WifiOff className="w-3.5 h-3.5 shrink-0" />
            )}
            {!collapsed && (
              <div className="truncate">
                <div className="font-bold leading-tight">{connectionStatus}</div>
                <div className="text-[10px] opacity-80">
                  {aiOnline ? "ML + OR-Tools Ready" : "Initializing..."}
                </div>
              </div>
            )}
          </div>
        </div>
      </aside>
    </>
  );
}
