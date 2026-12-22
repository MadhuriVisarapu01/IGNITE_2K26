import React from "react";
import { AlertOctagon, ArrowUpCircle, Info, MinusCircle } from "lucide-react";

const PRIORITY_META = {
  CRITICAL: {
    label: "CRITICAL",
    icon: AlertOctagon,
    classes: "bg-red-600 text-white border-red-700 shadow-sm",
  },
  HIGH: {
    label: "HIGH",
    icon: ArrowUpCircle,
    classes: "bg-orange-500 text-white border-orange-600",
  },
  MEDIUM: {
    label: "MEDIUM",
    icon: Info,
    classes: "bg-amber-100 text-amber-900 border-amber-300",
  },
  LOW: {
    label: "LOW",
    icon: MinusCircle,
    classes: "bg-slate-100 text-slate-700 border-slate-300",
  },
};

export default function PriorityBadge({ priority = "MEDIUM" }) {
  const key = String(priority).toUpperCase();
  const meta = PRIORITY_META[key] || PRIORITY_META.MEDIUM;
  const Icon = meta.icon;

  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold border ${meta.classes}`}
    >
      <Icon className="w-3 h-3" aria-hidden="true" />
      {meta.label}
    </span>
  );
}
