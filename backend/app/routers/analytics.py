"""Analytics aggregation endpoints for the RAKSHA AI 2.0 Command Center."""

from collections import Counter
from datetime import datetime
from fastapi import APIRouter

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
