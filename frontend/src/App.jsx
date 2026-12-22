import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Bell, X } from "lucide-react";
import EmergencyMap from "./components/EmergencyMap";
import IncidentDetailModal from "./components/IncidentDetailModal";
import Sidebar, { CITIZEN_ALLOWED_TABS } from "./components/Sidebar";
import TopBar from "./components/TopBar";
import { useAuth } from "./context/AuthContext";
import { useRealtimeSync } from "./hooks/useRealtimeSync";
import AIIntelligenceWorkspace from "./pages/AIIntelligenceWorkspace";
import AdminResources from "./pages/AdminResources";
import AnalyticsDashboard from "./pages/AnalyticsDashboard";
import AuthModal from "./pages/AuthModal";
import CitizenPortal from "./pages/CitizenPortal";
import CommunityNetworkPage from "./pages/CommunityNetworkPage";
import DuplicateDetectionPage from "./pages/DuplicateDetectionPage";
import OfflineReportsPage from "./pages/OfflineReportsPage";
import OptimizationWorkspace from "./pages/OptimizationWorkspace";
import OverviewDashboard from "./pages/OverviewDashboard";
import PerformanceIntelligencePage from "./pages/PerformanceIntelligencePage";
import ResponderDashboard from "./pages/ResponderDashboard";
import SettingsView from "./pages/SettingsView";
import VoiceReportingPage from "./pages/VoiceReportingPage";
import { api } from "./services/api";

export default function App() {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState("overview");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);

  const [incidents, setIncidents] = useState([]);
  const [resources, setResources] = useState([]);
  const [optimization, setOptimization] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [systemHealth, setSystemHealth] = useState(null);
  const [loading, setLoading] = useState(false);
  const [selectedIncident, setSelectedIncident] = useState(null);
  const [globalError, setGlobalError] = useState("");
  const [toastNotif, setToastNotif] = useState(null);
  const seenNotifIdsRef = useRef(new Set());
  const initialNotifLoadRef = useRef(true);

  const loadDashboardData = useCallback(async () => {
    setLoading(true);
    setGlobalError("");
    try {
      const [healthRes, incidentsRes, resourcesRes, optRes, notifRes, analyticsRes] =
        await Promise.all([
          api.getHealth(),
          api.listIncidents(),
          api.listResources(),
          api.getOptimizationResults(),
          api.listNotifications(),
          api.getAnalytics(),
        ]);
      setSystemHealth(healthRes);
      setIncidents(incidentsRes);
      setResources(resourcesRes);
      setOptimization(optRes);
      setNotifications(notifRes);
      setAnalytics(analyticsRes);
    } catch (err) {
      setGlobalError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboardData();
  }, [loadDashboardData]);

  // Keep citizen and responder users on their respective role-allowed tabs
  useEffect(() => {
    if (user?.role === "citizen" && !CITIZEN_ALLOWED_TABS.has(activeTab)) {
      setActiveTab("reports");
    } else if (
      (user?.role === "responder" || user?.role === "admin") &&
      CITIZEN_ALLOWED_TABS.has(activeTab)
    ) {
      setActiveTab("overview");
    }
  }, [user, activeTab]);

  const { connectionStatus, lastUpdate, networkError } = useRealtimeSync({
    onIncidentsUpdate: setIncidents,
    onResourcesUpdate: setResources,
    onFullRefresh: loadDashboardData,
  });

  const handleAcceptIncident = async (id) => {
    await api.acceptIncident(id);
    await loadDashboardData();
  };

  const handleUpdateStatus = async (id, payload) => {
    await api.updateIncidentStatus(id, payload);
    await loadDashboardData();
  };

  const handleRunOptimization = async (reason) => {
    await api.runOptimization(reason);
    await loadDashboardData();
  };

  const handleApproveAssignment = async (assignmentId) => {
    await api.approveAssignment(assignmentId);
    await loadDashboardData();
  };

  const handleSimulate = async (scenario) => {
    await api.simulateScenario(scenario);
    await loadDashboardData();
  };

  const handleSimulateFailure = async () => {
    await api.simulateResourceFailure();
    await loadDashboardData();
  };

  const handleResetSimulation = async () => {
    await api.resetSimulation();
    await loadDashboardData();
  };

  const handleCreateResource = async (payload) => {
    await api.createResource(payload);
    await loadDashboardData();
  };

  const handleUpdateResource = async (id, payload) => {
    await api.updateResource(id, payload);
    await loadDashboardData();
  };

  const visibleNotifications = useMemo(() => {
    return notifications.filter((n) => {
      if (n.target_uid) {
        return user?.uid === n.target_uid;
      }
      if (n.target_role) {
        if (!user) return false;
        if (n.target_role === "responder") {
          return user.role === "responder" || user.role === "admin";
        }
        return user.role === n.target_role;
      }
      return true;
    });
  }, [notifications, user]);

  useEffect(() => {
    if (initialNotifLoadRef.current) {
      if (notifications.length > 0) {
        notifications.forEach((n) => seenNotifIdsRef.current.add(n.id));
        initialNotifLoadRef.current = false;
      }
      return;
    }
    const newest = visibleNotifications.find((n) => !seenNotifIdsRef.current.has(n.id));
    visibleNotifications.forEach((n) => seenNotifIdsRef.current.add(n.id));
    if (newest) {
      setToastNotif(newest);
    }
  }, [visibleNotifications, notifications]);

  const canRespond = Boolean(user && (user.role === "responder" || user.role === "admin"));

  return (
    <div className="min-h-screen flex bg-[#060B17] text-slate-100">
      <Sidebar
        activeTab={activeTab}
        onTabChange={setActiveTab}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed(!sidebarCollapsed)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        connectionStatus={connectionStatus}
        aiOnline={Boolean(systemHealth?.ai_model_loaded)}
        userRole={user?.role || null}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <TopBar
          activeTab={activeTab}
          onOpenMobile={() => setMobileMenuOpen(true)}
          onOpenAuth={() => setAuthOpen(true)}
          notifications={visibleNotifications}
        />

        {toastNotif && (
          <div
            role="status"
            aria-live="polite"
            className="fixed bottom-5 right-5 z-50 max-w-sm bg-[#0B1426] border border-blue-500/50 shadow-2xl rounded-2xl p-4 flex items-start gap-3 animate-page-enter"
          >
            <Bell className="w-5 h-5 text-blue-400 shrink-0 mt-0.5" />
            <div className="flex-1 text-xs space-y-1">
              <div className="font-bold text-white">{toastNotif.title}</div>
              <div className="text-slate-300">{toastNotif.message}</div>
            </div>
            <button
              type="button"
              onClick={() => setToastNotif(null)}
              aria-label="Dismiss notification"
              className="text-slate-400 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        <main className="flex-1 p-4 sm:p-6 max-w-[1600px] w-full mx-auto">
          {globalError && (
            <div
              role="alert"
              className="mb-5 p-4 rounded-xl bg-red-950/80 border border-red-700 text-red-200 text-sm"
            >
              {globalError}
            </div>
          )}

          {activeTab === "overview" && (
            <OverviewDashboard
              incidents={incidents}
              resources={resources}
              optimization={optimization}
              notifications={notifications}
              analytics={analytics}
              onSelectIncident={setSelectedIncident}
              onRunOptimization={handleRunOptimization}
              onSimulate={handleSimulate}
              onSimulateFailure={handleSimulateFailure}
              onResetSimulation={handleResetSimulation}
              onRequireAuth={() => setAuthOpen(true)}
              connectionStatus={connectionStatus}
              lastUpdate={lastUpdate}
              networkError={networkError}
            />
          )}

          {activeTab === "reports" && (
            <div className="animate-page-enter">
              <CitizenPortal
                onIncidentCreated={() => loadDashboardData()}
                onRequireAuth={() => setAuthOpen(true)}
              />
            </div>
          )}

          {activeTab === "voice" && (
            <VoiceReportingPage
              onIncidentCreated={() => loadDashboardData()}
              onRequireAuth={() => setAuthOpen(true)}
            />
          )}

          {activeTab === "duplicates" && (
            <DuplicateDetectionPage
              incidents={incidents}
              onIncidentUpdated={() => loadDashboardData()}
              onRequireAuth={() => setAuthOpen(true)}
            />
          )}

          {activeTab === "community" && (
            <CommunityNetworkPage onRequireAuth={() => setAuthOpen(true)} />
          )}

          {activeTab === "offline" && (
            <OfflineReportsPage
              onIncidentCreated={() => loadDashboardData()}
              onRequireAuth={() => setAuthOpen(true)}
            />
          )}

          {activeTab === "performance" && <PerformanceIntelligencePage />}

          {activeTab === "map" && (
            <div className="glass-panel rounded-2xl p-4 animate-page-enter">
              <EmergencyMap
                incidents={incidents}
                resources={resources}
                recommendations={optimization?.recommended_assignments || []}
                heightClass="h-[680px]"
                onSelectIncident={setSelectedIncident}
                connectionStatus={connectionStatus}
                lastUpdate={lastUpdate}
                networkError={networkError}
              />
            </div>
          )}

          {activeTab === "ai" && (
            <AIIntelligenceWorkspace
              incidents={incidents}
              optimization={optimization}
              onSelectIncident={setSelectedIncident}
            />
          )}

          {activeTab === "resources" && (
            <div className="animate-page-enter">
              <AdminResources
                resources={resources}
                optimization={optimization}
                onCreateResource={handleCreateResource}
                onUpdateResource={handleUpdateResource}
                onRequireAuth={() => setAuthOpen(true)}
              />
            </div>
          )}

          {activeTab === "optimization" && (
            <OptimizationWorkspace
              incidents={incidents}
              resources={resources}
              optimization={optimization}
              onRunOptimization={handleRunOptimization}
              onApproveAssignment={handleApproveAssignment}
              onRequireAuth={() => setAuthOpen(true)}
              onDataChanged={loadDashboardData}
            />
          )}

          {activeTab === "responder" && (
            <div className="animate-page-enter">
              <ResponderDashboard
                incidents={incidents}
                loading={loading}
                onRefresh={loadDashboardData}
                onSelectIncident={setSelectedIncident}
                onAcceptIncident={handleAcceptIncident}
                onRequireAuth={() => setAuthOpen(true)}
              />
            </div>
          )}

          {activeTab === "analytics" && (
            <div className="animate-page-enter">
              <AnalyticsDashboard analytics={analytics} />
            </div>
          )}

          {activeTab === "settings" && (
            <SettingsView
              systemHealth={systemHealth}
              connectionStatus={connectionStatus}
              onResetSimulation={handleResetSimulation}
              onRequireAuth={() => setAuthOpen(true)}
            />
          )}
        </main>

        <footer className="border-t border-white/[0.06] py-3 px-6 text-center text-[11px] text-slate-400">
          RAKSHA AI 2.0 Emergency Operations Command Centre • Storage: {systemHealth?.storage_mode || "local_dev_fallback"} • Simulated Responders (Hackathon MVP)
        </footer>
      </div>

      <AuthModal isOpen={authOpen} onClose={() => setAuthOpen(false)} />

      {selectedIncident && (
        <IncidentDetailModal
          incident={selectedIncident}
          canRespond={canRespond}
          onClose={() => setSelectedIncident(null)}
          onAccept={handleAcceptIncident}
          onUpdateStatus={handleUpdateStatus}
        />
      )}
    </div>
  );
}
