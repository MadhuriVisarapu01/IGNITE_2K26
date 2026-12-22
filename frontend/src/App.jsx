import React, { useCallback, useEffect, useState } from "react";
import Navbar from "./components/Navbar";
import IncidentDetailModal from "./components/IncidentDetailModal";
import { useAuth } from "./context/AuthContext";
import { useRealtimeSync } from "./hooks/useRealtimeSync";
import AuthModal from "./pages/AuthModal";
import CitizenPortal from "./pages/CitizenPortal";
import CommandCentre from "./pages/CommandCentre";
import ResponderDashboard from "./pages/ResponderDashboard";
import AdminResources from "./pages/AdminResources";
import AnalyticsDashboard from "./pages/AnalyticsDashboard";
import { api } from "./services/api";

export default function App() {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState("command");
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

  const canRespond = Boolean(user && (user.role === "responder" || user.role === "admin"));

  return (
    <div className="min-h-screen flex flex-col bg-[#0A1124] text-slate-100">
      <Navbar
        activeTab={activeTab}
        onTabChange={setActiveTab}
        onOpenAuth={() => setAuthOpen(true)}
        systemHealth={systemHealth}
        notificationCount={notifications.length}
      />

      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-6">
        {globalError && (
          <div
            role="alert"
            className="mb-6 p-4 rounded-xl bg-red-950/80 border border-red-700 text-red-200 text-sm"
          >
            {globalError}
          </div>
        )}

        {activeTab === "command" && (
          <CommandCentre
            incidents={incidents}
            resources={resources}
            optimization={optimization}
            notifications={notifications}
            analytics={analytics}
            loading={loading}
            onSelectIncident={setSelectedIncident}
            onRunOptimization={handleRunOptimization}
            onApproveAssignment={handleApproveAssignment}
            onSimulate={handleSimulate}
            onSimulateFailure={handleSimulateFailure}
            onResetSimulation={handleResetSimulation}
            onRequireAuth={() => setAuthOpen(true)}
            connectionStatus={connectionStatus}
            lastUpdate={lastUpdate}
            networkError={networkError}
          />
        )}

        {activeTab === "citizen" && (
          <CitizenPortal
            onIncidentCreated={() => loadDashboardData()}
            onRequireAuth={() => setAuthOpen(true)}
          />
        )}

        {activeTab === "responder" && (
          <ResponderDashboard
            incidents={incidents}
            loading={loading}
            onRefresh={loadDashboardData}
            onSelectIncident={setSelectedIncident}
            onAcceptIncident={handleAcceptIncident}
            onRequireAuth={() => setAuthOpen(true)}
          />
        )}

        {activeTab === "resources" && (
          <AdminResources
            resources={resources}
            optimization={optimization}
            onCreateResource={handleCreateResource}
            onUpdateResource={handleUpdateResource}
            onRequireAuth={() => setAuthOpen(true)}
          />
        )}

        {activeTab === "analytics" && <AnalyticsDashboard analytics={analytics} />}
      </main>

      <footer className="border-t border-slate-800 py-4 px-6 text-center text-xs text-slate-400">
        RAKSHA AI 2.0 • Storage: {systemHealth?.storage_mode || "initializing"} •{" "}
        Google OR-Tools + Scikit-learn + NetworkX • Simulated Emergency Responders (Hackathon MVP)
      </footer>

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
