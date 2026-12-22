"""Analytics aggregation endpoints for the RAKSHA AI 2.0 Command Center."""

from collections import Counter
from datetime import datetime, timedelta, timezone
from typing import Optional
from fastapi import APIRouter, Query

from app.schemas import AnalyticsResponse, CategoryStat, PriorityStat, StatusStat, TrendPoint
from app.services.firebase_service import firebase_service

router = APIRouter(tags=["Analytics"])

ALL_CATEGORIES = ["ACCIDENT", "FIRE", "MEDICAL", "TRAFFIC", "FLOOD"]
ALL_STATUSES = ["REPORTED", "UNDER_REVIEW", "APPROVED", "ASSIGNED", "EN_ROUTE", "RESOLVED", "CLOSED"]
ALL_PRIORITIES = ["CRITICAL", "HIGH", "MEDIUM", "LOW"]


@router.get("", response_model=AnalyticsResponse)
@router.get("/", response_model=AnalyticsResponse, include_in_schema=False)
def get_analytics():
    """Compute real-time incident, resource, and optimization metrics."""
    incidents = firebase_service.list_incidents()
    resources = firebase_service.list_resources()
    latest_opt = firebase_service.get_latest_optimization_run()

    total = len(incidents)
    resolved = sum(
        1 for item in incidents if str(item.get("status", "")).upper() in ("RESOLVED", "CLOSED")
    )
    active = total - resolved
    critical = sum(
        1
        for item in incidents
        if str(item.get("priority", "")).upper() == "CRITICAL"
        and str(item.get("status", "")).upper() not in ("RESOLVED", "CLOSED")
    )
    unassigned = sum(
        1
        for item in incidents
        if str(item.get("status", "")).upper() in ("REPORTED", "UNDER_REVIEW", "APPROVED")
        and not item.get("assigned_resource")
    )
    human_review = sum(
        1
        for item in incidents
        if item.get("ai_classification", {}).get("human_review_recommended")
        and not item.get("human_verified")
    )

    confidences = [
        float(item.get("ai_classification", {}).get("confidence", 0.0))
        for item in incidents
        if item.get("ai_classification")
    ]
    avg_confidence = round(sum(confidences) / len(confidences), 4) if confidences else 0.0

    simulated_count = sum(1 for item in incidents if item.get("is_simulated"))
    live_count = total - simulated_count

    total_res = len(resources)
    assigned_res = sum(1 for r in resources if str(r.get("availability", "")).upper() in ("ASSIGNED", "BUSY"))
    util_pct = round((assigned_res / total_res) * 100.0, 1) if total_res else 0.0

    assigned_or_resolved = sum(
        1
        for item in incidents
        if str(item.get("status", "")).upper() in ("ASSIGNED", "EN_ROUTE", "RESOLVED", "CLOSED")
    )
    assign_rate = round((assigned_or_resolved / total) * 100.0, 1) if total else 0.0

    avg_eta = float(latest_opt.get("avg_estimated_response_time_min", 0.0)) if latest_opt else 0.0

    cat_counts = Counter(
        str(item.get("category") or item.get("ai_classification", {}).get("predicted_category", "ACCIDENT")).upper()
        for item in incidents
    )
    status_counts = Counter(str(item.get("status", "REPORTED")).upper() for item in incidents)
    prio_counts = Counter(str(item.get("priority", "MEDIUM")).upper() for item in incidents)

    # Group incidents by hour bucket for trend chart
    bucket_counts: Counter = Counter()
    for item in incidents:
        raw_ts = item.get("created_at", "")
        try:
            dt = datetime.fromisoformat(str(raw_ts).replace("Z", "+00:00"))
            bucket = dt.strftime("%H:00")
        except ValueError:
            bucket = "00:00"
        bucket_counts[bucket] += 1
    trend_over_time = [
        TrendPoint(time_bucket=b, count=bucket_counts[b]) for b in sorted(bucket_counts.keys())
    ]

    return AnalyticsResponse(
        total_incidents=total,
        active_incidents=active,
        resolved_incidents=resolved,
        critical_incidents=critical,
        unassigned_incidents=unassigned,
        human_review_count=human_review,
        avg_confidence=avg_confidence,
        avg_estimated_response_time_min=avg_eta,
        resource_utilization_pct=util_pct,
        assignment_success_rate_pct=assign_rate,
        simulated_count=simulated_count,
        live_count=live_count,
        by_category=[CategoryStat(category=c, count=cat_counts.get(c, 0)) for c in ALL_CATEGORIES],
        by_status=[StatusStat(status=s, count=status_counts.get(s, 0)) for s in ALL_STATUSES if status_counts.get(s, 0) > 0 or s in ("REPORTED", "ASSIGNED", "EN_ROUTE", "RESOLVED")],
        by_priority=[PriorityStat(priority=p, count=prio_counts.get(p, 0)) for p in ALL_PRIORITIES],
        trend_over_time=trend_over_time,
    )


@router.get("/performance")
def get_performance_intelligence(
    range_type: str = Query(default="30d", alias="range"),
    start_date: Optional[str] = Query(default=None),
    end_date: Optional[str] = Query(default=None),
):
    """Comprehensive Emergency Performance Intelligence filtered by date range."""
    incidents = firebase_service.list_incidents()
    resources = firebase_service.list_resources()
    volunteers = firebase_service.list_volunteers()
    latest_opt = firebase_service.get_latest_optimization_run()

    now = datetime.now(timezone.utc)
    cutoff = None
    end_cutoff = None
    if range_type == "today":
        cutoff = now.replace(hour=0, minute=0, second=0, microsecond=0)
    elif range_type == "7d":
        cutoff = now - timedelta(days=7)
    elif range_type == "30d":
        cutoff = now - timedelta(days=30)
    elif range_type == "custom" and start_date:
        try:
            cutoff = datetime.fromisoformat(start_date).replace(tzinfo=timezone.utc)
        except ValueError:
            cutoff = None
        if end_date:
            try:
                end_cutoff = datetime.fromisoformat(end_date).replace(tzinfo=timezone.utc) + timedelta(days=1)
            except ValueError:
                end_cutoff = None

    filtered = []
    for inc in incidents:
        try:
            dt = datetime.fromisoformat(str(inc.get("created_at", "")).replace("Z", "+00:00"))
        except ValueError:
            dt = now
        if cutoff and dt < cutoff:
            continue
        if end_cutoff and dt >= end_cutoff:
            continue
        filtered.append((inc, dt))

    total = len(filtered)
    resolved_items = [(i, d) for i, d in filtered if str(i.get("status", "")).upper() in ("RESOLVED", "CLOSED")]
    resolved = len(resolved_items)
    active = total - resolved
    critical = sum(1 for i, _ in filtered if str(i.get("priority", "")).upper() == "CRITICAL" and str(i.get("status", "")).upper() not in ("RESOLVED", "CLOSED"))
    pending = sum(1 for i, _ in filtered if str(i.get("status", "")).upper() in ("REPORTED", "UNDER_REVIEW", "APPROVED"))
    duplicates_detected = sum(1 for i, _ in filtered if i.get("potential_duplicate_of") or i.get("duplicate_status") in ("FLAGGED", "CONFIRMED_DUPLICATE", "MERGED"))
    offline_synced = sum(1 for i, _ in filtered if i.get("submitted_offline"))

    # Verified actual resolution time in minutes (from created_at to updated_at for resolved incidents)
    res_durations = []
    for inc, created_dt in resolved_items:
        try:
            upd_dt = datetime.fromisoformat(str(inc.get("updated_at", "")).replace("Z", "+00:00"))
            mins = max(1.0, (upd_dt - created_dt).total_seconds() / 60.0)
            res_durations.append(mins)
        except ValueError:
            pass
    avg_resolution_min = round(sum(res_durations) / len(res_durations), 1) if res_durations else 0.0

    avg_est_eta = float(latest_opt.get("avg_estimated_response_time_min", 0.0)) if latest_opt else 0.0
    total_res = len(resources)
    assigned_res = sum(1 for r in resources if str(r.get("availability", "")).upper() in ("ASSIGNED", "BUSY"))
    util_pct = round((assigned_res / total_res) * 100.0, 1) if total_res else 0.0

    verified_vols = sum(1 for v in volunteers if v.get("verified"))
    active_vol_tasks = sum(1 for v in volunteers if v.get("active_task_id"))

    daily_counts: Counter = Counter()
    weekly_counts: Counter = Counter()
    monthly_counts: Counter = Counter()
    cat_counts: Counter = Counter()
    sev_counts: Counter = Counter()

    for inc, dt in filtered:
        daily_counts[dt.strftime("%Y-%m-%d")] += 1
        weekly_counts[dt.strftime("%Y-W%W")] += 1
        monthly_counts[dt.strftime("%Y-%m")] += 1
        cat_counts[str(inc.get("category", "ACCIDENT")).upper()] += 1
        sev_counts[str(inc.get("priority", "MEDIUM")).upper()] += 1

    return {
        "range": range_type,
        "kpis": {
            "total_reports": total,
            "active_incidents": active,
            "critical_incidents": critical,
            "resolved_incidents": resolved,
            "pending_incidents": pending,
            "estimated_avg_response_time_min": avg_est_eta,
            "verified_avg_resolution_time_min": avg_resolution_min,
            "resource_utilization_pct": util_pct,
            "duplicate_reports_detected": duplicates_detected,
            "community_volunteers_total": len(volunteers),
            "community_volunteers_verified": verified_vols,
            "community_volunteers_active_tasks": active_vol_tasks,
            "offline_reports_synchronized": offline_synced,
        },
        "daily_trends": [{"label": k, "count": daily_counts[k]} for k in sorted(daily_counts.keys())],
        "weekly_trends": [{"label": k, "count": weekly_counts[k]} for k in sorted(weekly_counts.keys())],
        "monthly_trends": [{"label": k, "count": monthly_counts[k]} for k in sorted(monthly_counts.keys())],
        "by_category": [{"category": c, "count": cat_counts.get(c, 0)} for c in ALL_CATEGORIES],
        "by_severity": [{"severity": s, "count": sev_counts.get(s, 0)} for s in ALL_PRIORITIES],
        "resolution_stats": [
            {"status": "Resolved", "count": resolved},
            {"status": "Active", "count": active},
        ],
    }
