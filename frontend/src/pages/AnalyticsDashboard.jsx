import React, { useState } from "react";
import { Activity, AlertTriangle, CheckCircle2, Clock, Cpu, Gauge, ShieldAlert } from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const CATEGORY_COLORS = {
  ACCIDENT: "#f97316",
  FIRE: "#dc2626",
  MEDICAL: "#e11d48",
  TRAFFIC: "#0284c7",
  FLOOD: "#0ea5e9",
};

const PRIORITY_COLORS = {
  CRITICAL: "#dc2626",
  HIGH: "#f97316",
  MEDIUM: "#f59e0b",
  LOW: "#64748b",
};

const STATUS_COLORS = {
  REPORTED: "#dc2626",
  UNDER_REVIEW: "#f59e0b",
  APPROVED: "#0284c7",
  ASSIGNED: "#2563eb",
  EN_ROUTE: "#4f46e5",
  RESOLVED: "#059669",
  CLOSED: "#334155",
};

export default function AnalyticsDashboard({ analytics }) {
  if (!analytics) {
    return (
      <div className="bg-white text-slate-700 rounded-2xl p-8 text-center">
        Loading analytics...
      </div>
    );
  }

  const kpis = [
    { label: "Total Incidents", value: analytics.total_incidents, icon: ShieldAlert, accent: "text-slate-900" },
    { label: "Active Incidents", value: analytics.active_incidents, icon: Activity, accent: "text-red-600" },
    { label: "Resolved", value: analytics.resolved_incidents, icon: CheckCircle2, accent: "text-emerald-600" },
    { label: "Avg Est. ETA", value: `${analytics.avg_estimated_response_time_min}m`, icon: Clock, accent: "text-blue-700" },
    { label: "Resource Utilization", value: `${analytics.resource_utilization_pct}%`, icon: Gauge, accent: "text-indigo-700" },
    { label: "Avg AI Confidence", value: `${Math.round(analytics.avg_confidence * 100)}%`, icon: Cpu, accent: "text-sky-700" },
  ];

  return (
    <div className="space-y-6">
      <div className="bg-[#111B36] border border-slate-700 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-200">
        <span>
          <strong>Data Provenance:</strong> {analytics.simulated_count} Simulated Incidents • {analytics.live_count} Live Citizen Reports
        </span>
        <span>
          Assignment Success Rate: <strong className="text-emerald-400">{analytics.assignment_success_rate_pct}%</strong> • Unassigned: <strong className="text-amber-400">{analytics.unassigned_incidents}</strong>
        </span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div key={kpi.label} className="bg-white text-slate-900 rounded-2xl shadow-lg border border-slate-200 p-4">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{kpi.label}</span>
                <Icon className={`w-4 h-4 ${kpi.accent}`} aria-hidden="true" />
              </div>
              <div className={`text-2xl font-extrabold ${kpi.accent}`}>{kpi.value}</div>
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white text-slate-900 rounded-2xl shadow-xl border border-slate-200 p-5">
          <h3 className="text-base font-bold mb-1">Incident Trends Over Time</h3>
          <p className="text-xs text-slate-500 mb-4">Hourly incident volume across active &amp; simulated reports</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={analytics.trend_over_time || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="time_bucket" tick={{ fill: "#334155", fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fill: "#334155", fontSize: 11 }} />
                <Tooltip />
                <Area type="monotone" dataKey="count" stroke="#dc2626" fill="#fecaca" strokeWidth={2.5} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white text-slate-900 rounded-2xl shadow-xl border border-slate-200 p-5">
          <h3 className="text-base font-bold mb-1">Incidents by Category</h3>
          <p className="text-xs text-slate-500 mb-4">NLP + Visual AI Classification</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics.by_category}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="category" tick={{ fill: "#334155", fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fill: "#334155", fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                  {analytics.by_category.map((entry) => (
                    <Cell key={entry.category} fill={CATEGORY_COLORS[entry.category] || "#334155"} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white text-slate-900 rounded-2xl shadow-xl border border-slate-200 p-5">
          <h3 className="text-base font-bold mb-1">Incidents by Priority</h3>
          <p className="text-xs text-slate-500 mb-4">Explainable Urgency Scoring</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics.by_priority}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="priority" tick={{ fill: "#334155", fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fill: "#334155", fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                  {analytics.by_priority.map((entry) => (
                    <Cell key={entry.priority} fill={PRIORITY_COLORS[entry.priority] || "#334155"} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white text-slate-900 rounded-2xl shadow-xl border border-slate-200 p-5">
          <h3 className="text-base font-bold mb-1">Status Tracking</h3>
          <p className="text-xs text-slate-500 mb-4">Workflow &amp; Resolution Breakdown</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={analytics.by_status}
                  dataKey="count"
                  nameKey="status"
                  cx="50%"
                  cy="50%"
                  outerRadius={80}
                  label={({ status, count }) => `${status}: ${count}`}
                >
                  {analytics.by_status.map((entry) => (
                    <Cell key={entry.status} fill={STATUS_COLORS[entry.status] || "#64748b"} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}
