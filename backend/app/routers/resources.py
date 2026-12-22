"""Emergency resource management endpoints (Ambulances, Fire Units, Rescue, Hospitals)."""

from typing import List
from fastapi import APIRouter, Depends, HTTPException, status

from app.auth import require_roles
from app.schemas import (
    AuthUser,
    ResourceCreateRequest,
    ResourceResponse,
    ResourceUpdateRequest,
)
from app.services.firebase_service import firebase_service
from app.services.optimization_service import run_ortools_optimization

router = APIRouter(tags=["Resources"])


@router.get("", response_model=List[ResourceResponse])
@router.get("/", response_model=List[ResourceResponse], include_in_schema=False)
def list_resources():
    """List all emergency resources and hospitals."""
    return [ResourceResponse(**r) for r in firebase_service.list_resources()]


@router.post("", response_model=ResourceResponse, status_code=status.HTTP_201_CREATED)
@router.post("/", response_model=ResourceResponse, status_code=status.HTTP_201_CREATED, include_in_schema=False)
def create_resource(
    payload: ResourceCreateRequest,
    _: AuthUser = Depends(require_roles("admin", "responder")),
):
    """Register a new simulated or operational emergency resource (RBAC protected)."""
    created = firebase_service.create_resource(payload.model_dump())
    return ResourceResponse(**created)


@router.patch("/{resource_id}", response_model=ResourceResponse)
def update_resource(
    resource_id: str,
    payload: ResourceUpdateRequest,
    _: AuthUser = Depends(require_roles("admin", "responder")),
):
    """Update resource availability/location and trigger dynamic re-optimization."""
    updates = {k: v for k, v in payload.model_dump().items() if v is not None}
    if not updates:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No valid resource fields provided to update.",
        )

    updated = firebase_service.update_resource(resource_id, updates)
    if updated is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Resource {resource_id} not found.",
        )

    # Dynamic reallocation when resource availability changes
    if "availability" in updates:
        incidents = firebase_service.list_incidents()
        resources = firebase_service.list_resources()
        prev_run = firebase_service.get_latest_optimization_run()
        new_run = run_ortools_optimization(
            incidents=incidents,
            resources=resources,
            previous_run=prev_run,
            trigger_reason=f"Resource {resource_id} availability -> {updates['availability']}",
        )
        firebase_service.save_optimization_run(new_run.model_dump())
        firebase_service.add_notification(
            ntype="REOPTIMIZATION",
            severity="WARNING" if updates["availability"] != "AVAILABLE" else "INFO",
            title=f"Resource {resource_id} {updates['availability']}",
            message=f"Dynamic re-optimization completed ({len(new_run.reallocation_changes)} allocation changes).",
        )

    return ResourceResponse(**updated)
