"""Urgency Scoring Weights configuration & immediate ranking recalculation endpoints."""

from typing import Dict, Optional
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel

from app.auth import require_roles
from app.schemas import AuthUser
from app.services.firebase_service import firebase_service
from app.services.optimization_service import run_ortools_optimization
from app.services.urgency_engine import (
    DEFAULT_URGENCY_WEIGHTS,
    compute_weighted_urgency,
    validate_weights,
)

router = APIRouter(tags=["Urgency Scoring"])


class WeightsUpdateRequest(BaseModel):
    weights: Dict[str, float]


def _recalculate_all_incidents(weights: Dict[str, float], reason: str):
    incidents = firebase_service.list_incidents()
    before_ranks = [
        {"incident_id": i.get("incident_id") or i.get("id"), "title": i["title"], "urgency_score": i.get("urgency_score", 50), "priority": i.get("priority", "MEDIUM")}
        for i in incidents
    ]

    for inc in incidents:
        if str(inc.get("status", "")).upper() in ("RESOLVED", "CLOSED"):
            continue
        inc_id = str(inc.get("incident_id") or inc.get("id"))
        ai_conf = float(inc.get("ai_confidence") or inc.get("ai_classification", {}).get("confidence", 0.7))
        cat = str(inc.get("category") or "ACCIDENT")
        vis = inc.get("visual_analysis", {}).get("visible_indicators") if inc.get("visual_analysis") else None
        res = compute_weighted_urgency(
            description=inc.get("description", ""),
            category=cat,
            ai_confidence=ai_conf,
            weights=weights,
            people_affected=inc.get("people_affected"),
            visual_indicators=vis,
        )
        firebase_service.update_incident(
            inc_id,
            {
                "urgency_score": res["urgency_score"],
                "priority": res["priority"],
                "urgency_indicators": res["urgency_indicators"],
                "urgency_factors": res["urgency_factors"],
                "missing_factors": res["missing_factors"],
            },
        )

    updated_incidents = firebase_service.list_incidents()
    after_ranks = [
        {"incident_id": i.get("incident_id") or i.get("id"), "title": i["title"], "urgency_score": i.get("urgency_score", 50), "priority": i.get("priority", "MEDIUM")}
        for i in updated_incidents
    ]

    # Trigger dynamic re-optimization after ranking update
    resources = firebase_service.list_resources()
    prev_run = firebase_service.get_latest_optimization_run()
    opt = run_ortools_optimization(
        incidents=updated_incidents,
        resources=resources,
        previous_run=prev_run,
        trigger_reason=reason,
    )
    firebase_service.save_optimization_run(opt.model_dump())
    return before_ranks, after_ranks


@router.get("/weights")
def get_urgency_weights():
    """Return active urgency scoring weights, defaults, and config version history."""
    active = firebase_service.get_active_urgency_weights()
    return {
        "active_weights": active["weights"] if active else DEFAULT_URGENCY_WEIGHTS,
        "version": active["version"] if active else 0,
        "default_weights": DEFAULT_URGENCY_WEIGHTS,
        "history": firebase_service.list_urgency_config_history(),
    }


@router.put("/weights")
def update_urgency_weights(
    payload: WeightsUpdateRequest,
    current_user: AuthUser = Depends(require_roles("responder", "admin")),
):
    """Validate and save new urgency weights (must sum to 100%) and recalculate rankings."""
    try:
        validated = validate_weights(payload.weights)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(exc)) from exc

    saved = firebase_service.save_urgency_weights(validated, updated_by=current_user.name)
    before_ranks, after_ranks = _recalculate_all_incidents(
        validated, f"Urgency weights updated to v{saved['version']} by {current_user.name}"
    )
    return {
        "config": saved,
        "before_rankings": before_ranks,
        "after_rankings": after_ranks,
    }


@router.post("/weights/restore")
def restore_default_weights(
    current_user: AuthUser = Depends(require_roles("responder", "admin")),
):
    """Restore default urgency weights and recalculate rankings."""
    saved = firebase_service.save_urgency_weights(DEFAULT_URGENCY_WEIGHTS, updated_by=current_user.name)
    before_ranks, after_ranks = _recalculate_all_incidents(
        DEFAULT_URGENCY_WEIGHTS, f"Urgency weights restored to defaults by {current_user.name}"
    )
    return {
        "config": saved,
        "before_rankings": before_ranks,
        "after_rankings": after_ranks,
    }
