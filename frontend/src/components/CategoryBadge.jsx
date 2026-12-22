import React from "react";
import { Car, Flame, HeartPulse, TrafficCone } from "lucide-react";

const CATEGORY_META = {
  accident: {
    label: "Accident",
    icon: Car,
    classes: "bg-amber-100 text-amber-900 border-amber-300",
  },
  fire: {
    label: "Fire",
    icon: Flame,
    classes: "bg-red-100 text-red-900 border-red-300",
  },
  medical: {
    label: "Medical",
    icon: HeartPulse,
    classes: "bg-rose-100 text-rose-900 border-rose-300",
  },
  traffic: {
    label: "Traffic",
    icon: TrafficCone,
    classes: "bg-sky-100 text-sky-900 border-sky-300",
  },
};

export default function CategoryBadge({ category }) {
  const meta = CATEGORY_META[category] || {
    label: category || "Unknown",
    icon: Car,
    classes: "bg-slate-100 text-slate-800 border-slate-300",
  };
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
