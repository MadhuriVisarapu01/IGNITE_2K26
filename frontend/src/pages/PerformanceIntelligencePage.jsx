import React, { useCallback, useEffect, useState } from "react";
import { Download, FileText, Gauge } from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Pie,
  PieChart,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { api } from "../services/api";

const COLORS = ["#ef4444", "#f97316", "#eab308", "#3b82f6", "#10b981"];

export default function PerformanceIntelligencePage() {
  const [range, setRange] = useState("30d");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [data, setData] = useState(null);

  const loadPerf = useCallback(async () => {
    const res = await api.getPerformanceAnalytics(range, startDate, endDate);
    setData(res);
  }, [range, startDate, endDate]);

  useEffect(() => {
    loadPerf();
  }, [loadPerf]);

  const exportCsv = () => {
    if (!data) return;
    const rows = [
      ["Metric", "Value"],
      ...Object.entries(data.kpis).map(([k, v]) => [k, String(v)]),
    ];
    const csv = rows.map((r) => r.join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `raksha-performance-${range}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!data) {
    return <div className="glass-panel rounded-2xl p-8 text-center text-sm text-slate-300">Loading Performance Intelligence...</div>;
  }

  const k = data.kpis;
  const kpiList = [
    ["Total Reports", k.total_reports],
    ["Active Incidents", k.active_incidents],
    ["Critical Incidents", k.critical_incidents],
    ["Resolved Incidents", k.resolved_incidents],
    ["Pending Incidents", k.pending_incidents],
    ["Est. Avg Response", `${k.estimated_avg_response_time_min}m`],
    ["Verified Resolution", `${k.verified_avg_resolution_time_min}m`],
    ["Resource Utilization", `${k.resource_utilization_pct}%`],
    ["Duplicates Detected", k.duplicate_reports_detected],
    ["Verified Volunteers", `${k.community_volunteers_verified}/${k.community_volunteers_total}`],
    ["Offline Synced", k.offline_reports_synchronized],
  ];

  return (
    <div className="space-y-5 animate-page-enter">
      <div className="glass-panel rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <Gauge className="w-5 h-5 text-blue-400" />
            Emergency Performance Intelligence
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Distinguishes OR-Tools estimated response ETA from verified actual resolution duration.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: "today", label: "Today" },
            { id: "7d", label: "Last 7 Days" },
            { id: "30d", label: "Last 30 Days" },
            { id: "custom", label: "Custom" },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setRange(opt.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                range === opt.id ? "bg-red-600 text-white" : "bg-white/[0.06] text-slate-300"
              }`}
            >
              {opt.label}
            </button>
          ))}

          {range === "custom" && (
            <div className="flex items-center gap-1.5">
              <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="rounded bg-[#0B1426] border border-white/[0.1] px-2 py-1 text-xs text-white" />
              <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="rounded bg-[#0B1426] border border-white/[0.1] px-2 py-1 text-xs text-white" />
            </div>
          )}

          <button type="button" onClick={exportCsv} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold">
            <Download className="w-3.5 h-3.5" /> CSV
          </button>
          <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] text-white text-xs font-bold">
            <FileText className="w-3.5 h-3.5" /> PDF / Print
          </button>
        </div>
      </div>

      {/* 11 KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {kpiList.map(([label, val]) => (
          <div key={label} className="glass-card rounded-xl p-3.5">
            <div className="text-[10px] uppercase font-bold text-slate-400">{label}</div>
            <div className="text-xl font-extrabold text-white mt-1">{val}</div>
          </div>
        ))}
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="glass-panel rounded-2xl p-5">
          <h3 className="text-sm font-bold text-white mb-3">Daily Emergency Trends</h3>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.daily_trends}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="label" tick={{ fill: "#94a3b8", fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fill: "#94a3b8", fontSize: 11 }} />
                <Tooltip />
                <Area type="monotone" dataKey="count" stroke="#ef4444" fill="#ef444433" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-5">
          <h3 className="text-sm font-bold text-white mb-3">Weekly &amp; Monthly Trends</h3>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.weekly_trends}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="label" tick={{ fill: "#94a3b8", fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fill: "#94a3b8", fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="count" fill="#3b82f6" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-5">
          <h3 className="text-sm font-bold text-white mb-3">Emergency Category Distribution</h3>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.by_category}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="category" tick={{ fill: "#94a3b8", fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fill: "#94a3b8", fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                  {data.by_category.map((_, idx) => (
                    <Cell key={idx} fill={COLORS[idx % COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-5">
          <h3 className="text-sm font-bold text-white mb-3">Severity &amp; Resolution Breakdown</h3>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={data.by_severity} dataKey="count" nameKey="severity" cx="50%" cy="50%" outerRadius={75} label>
                  {data.by_severity.map((_, idx) => (
                    <Cell key={idx} fill={COLORS[idx % COLORS.length]} />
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
