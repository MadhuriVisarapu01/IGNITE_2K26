import React from "react";
import { AlertCircle, CheckCircle2, Clock, Navigation } from "lucide-react";

const STATUS_META = {
  reported: {
    label: "Reported",
    icon: AlertCircle,
    classes: "bg-red-100 text-red-800 border-red-300",
  },
  accepted: {
    label: "Accepted",
    icon: Clock,
    classes: "bg-amber-100 text-amber-900 border-amber-300",
  },
  en_route: {
    label: "En Route",
    icon: Navigation,
    classes: "bg-blue-100 text-blue-900 border-blue-300",
  },
  resolved: {
    label: "Resolved",
    icon: CheckCircle2,
    classes: "bg-emerald-100 text-emerald-900 border-emerald-300",
  },
};

export default function StatusBadge({ status }) {
  const meta = STATUS_META[status] || STATUS_META.reported;
  const Icon = meta.icon;

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${meta.classes}`}
    >
      <Icon className="w-3.5 h-3.5" aria-hidden="true" />
      {meta.label}
    </span>
  );
}
