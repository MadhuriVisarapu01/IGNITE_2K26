"""OR-Tools Constraint-Based Resource Optimization endpoints."""

from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.auth import require_roles
from app.schemas import AuthUser, OptimizationRunResponse, RecommendedAssignment
from app.services.firebase_service import firebase_service
from app.services.optimization_service import run_ortools_optimization

router = APIRouter(tags=["Optimization"])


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
