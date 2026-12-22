"""OR-Tools Constraint-Based Resource Optimization endpoints."""

from datetime import datetime, timezone
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel

from app.auth import require_roles
from app.schemas import AuthUser, OptimizationRunResponse, RecommendedAssignment
from app.services.firebase_service import firebase_service
from app.services.optimization_service import run_ortools_optimization

router = APIRouter(tags=["Optimization"])


class DecisionReasonRequest(BaseModel):
    reason: Optional[str] = ""


class ManualOverrideRequest(BaseModel):
    resource_id: str
    reason: Optional[str] = "Manual operator dispatch override"


@router.post("/run", response_model=OptimizationRunResponse)
def run_optimization(
    trigger_reason: str = Query(default="Manual operator optimization"),
    _: AuthUser = Depends(require_roles("admin", "responder")),
):
    """Run the Google OR-Tools multi-objective resource allocation solver."""
    incidents = firebase_service.list_incidents()
    resources = firebase_service.list_resources()
    prev_run = firebase_service.get_latest_optimization_run()

    result = run_ortools_optimization(
        incidents=incidents,
        resources=resources,
        previous_run=prev_run,
        trigger_reason=trigger_reason,
    )
    firebase_service.save_optimization_run(result.model_dump())
    firebase_service.add_notification(
        ntype="OPTIMIZATION_COMPLETE",
        severity="INFO",
        title="OR-Tools Optimization Completed",
        message=(
            f"Generated {len(result.recommended_assignments)} recommendations "
            f"(Score: {result.optimization_score}, Avg ETA: {result.avg_estimated_response_time_min} min). "
            "Awaiting human approval."
        ),
    )
    return result


@router.get("/results", response_model=Optional[OptimizationRunResponse])
def get_latest_results():
    """Retrieve the latest OR-Tools optimization run results."""
    latest = firebase_service.get_latest_optimization_run()
    if latest is None:
        return None
    return OptimizationRunResponse(**latest)


@router.post("/approve/{assignment_id}", response_model=RecommendedAssignment)
def approve_assignment(
    assignment_id: str,
    current_user: AuthUser = Depends(require_roles("admin", "responder")),
):
    """Human-in-the-loop approval of an OR-Tools recommended resource assignment."""
    approved = firebase_service.approve_assignment(
        assignment_id=assignment_id,
        approver_uid=current_user.uid,
        approver_name=current_user.name,
    )
    if approved is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Recommended assignment {assignment_id} not found in latest optimization run.",
        )
    return RecommendedAssignment(**approved)


@router.post("/reject/{assignment_id}", response_model=RecommendedAssignment)
def reject_assignment(
    assignment_id: str,
    payload: DecisionReasonRequest = DecisionReasonRequest(),
    current_user: AuthUser = Depends(require_roles("admin", "responder")),
):
    """Operator rejects an OR-Tools recommendation with an optional reason."""
    rejected = firebase_service.reject_assignment(
        assignment_id=assignment_id,
        operator_name=current_user.name,
        reason=payload.reason or "",
    )
    if rejected is None:
        raise HTTPException(status_code=404, detail=f"Assignment {assignment_id} not found.")
    return RecommendedAssignment(**rejected)


@router.post("/override/{incident_id}")
def manual_override_assignment(
    incident_id: str,
    payload: ManualOverrideRequest,
    current_user: AuthUser = Depends(require_roles("admin", "responder")),
):
    """Operator manually selects another suitable resource for an incident."""
    inc = firebase_service.get_incident(incident_id)
    res = firebase_service.get_resource(payload.resource_id)
    if not inc:
        raise HTTPException(status_code=404, detail=f"Incident {incident_id} not found.")
    if not res:
        raise HTTPException(status_code=404, detail=f"Resource {payload.resource_id} not found.")
    if res.get("availability") != "AVAILABLE":
        raise HTTPException(status_code=409, detail=f"Resource {payload.resource_id} is {res.get('availability')}, not AVAILABLE.")

    firebase_service.update_incident(
        incident_id,
        {
            "status": "ASSIGNED",
            "assigned_resource": res["resource_id"],
            "accepted_by_uid": current_user.uid,
            "accepted_by_name": f"{res['name']} (Manual Override by {current_user.name})",
            "responder_notes": payload.reason,
            "human_verified": True,
        },
    )
    firebase_service.update_resource(
        res["resource_id"],
        {"availability": "ASSIGNED", "current_assignment": incident_id},
    )
    firebase_service.add_notification(
        ntype="INCIDENT_ACCEPTED",
        severity="INFO",
        title=f"Your Report {incident_id} Was Assigned",
        message=f"Operator {current_user.name} manually assigned {res['name']} ({payload.reason}).",
        incident_id=incident_id,
        target_uid=inc.get("reporter_uid"),
        target_role="citizen",
    )
    return {
        "status": "APPROVED",
        "incident_id": incident_id,
        "resource_id": res["resource_id"],
        "operator": current_user.name,
        "reason": payload.reason,
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }
