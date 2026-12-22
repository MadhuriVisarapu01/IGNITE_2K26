"""Incident reporting, AI classification, automation engine, and responder workflow endpoints."""

from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.auth import get_current_user, require_roles
from app.schemas import (
    AIClassificationSchema,
    AuthUser,
    ClassifyPreviewRequest,
    IncidentCreateRequest,
    IncidentResponse,
    IncidentStatusUpdateRequest,
)
from app.services.ai_service import classify_incident
from app.services.firebase_service import firebase_service
from app.services.incident_intelligence import assess_urgency, detect_potential_duplicate
from app.services.optimization_service import run_ortools_optimization

router = APIRouter(tags=["Incidents"])


@router.post("/classify-preview", response_model=AIClassificationSchema)
def preview_classification(payload: ClassifyPreviewRequest):
    """Run live ML classification on an incident description before submission."""
    return classify_incident(payload.description)


@router.post("", response_model=IncidentResponse, status_code=status.HTTP_201_CREATED)
@router.post("/", response_model=IncidentResponse, status_code=status.HTTP_201_CREATED, include_in_schema=False)
def create_incident(
    payload: IncidentCreateRequest,
    current_user: AuthUser = Depends(get_current_user),
):
    """Event-driven incident creation: validate -> AI/visual classify -> duplicate check -> save -> optimize -> notify."""
    effective_description = payload.description
    if not effective_description and payload.visual_analysis:
        effective_description = payload.visual_analysis.generated_description
    if not effective_description or len(effective_description.strip()) < 10:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Provide at least 10 characters of description or analyze an emergency photograph.",
        )

    ai_result = classify_incident(effective_description)
    final_category = (payload.category_override or ai_result.predicted_category).lower()
    visual_indicators = payload.visual_analysis.visible_indicators if payload.visual_analysis else None

    priority, urgency_score, urgency_indicators = assess_urgency(
        description=effective_description,
        category=final_category,
        ai_confidence=ai_result.confidence,
        visual_indicators=visual_indicators,
    )

    existing = firebase_service.list_incidents()
    dup_id, dup_sim = detect_potential_duplicate(
        title=payload.title,
        description=effective_description,
        latitude=payload.latitude,
        longitude=payload.longitude,
        existing_incidents=existing,
    )

    record_payload = {
        "title": payload.title,
        "description": effective_description,
        "category": final_category.upper(),
        "priority": priority,
        "urgency_score": urgency_score,
        "urgency_indicators": urgency_indicators,
        "latitude": payload.latitude,
        "longitude": payload.longitude,
        "location_address": payload.location_address,
        "ai_classification": ai_result.model_dump(),
        "ai_confidence": ai_result.confidence,
        "human_verified": False,
        "assigned_resource": None,
        "image_urls": payload.image_urls,
        "visual_analysis": payload.visual_analysis.model_dump() if payload.visual_analysis else None,
        "potential_duplicate_of": dup_id,
        "duplicate_similarity": dup_sim,
        "is_simulated": payload.is_simulated,
        "reporter_uid": current_user.uid,
        "reporter_name": payload.reporter_name or current_user.name,
        "reporter_phone": payload.reporter_phone,
    }
    created = firebase_service.create_incident(record_payload)

    # Automation Engine: Trigger OR-Tools optimization & operator notification (awaiting human approval)
    all_incidents = firebase_service.list_incidents()
    all_resources = firebase_service.list_resources()
    prev_run = firebase_service.get_latest_optimization_run()
    opt_run = run_ortools_optimization(
        incidents=all_incidents,
        resources=all_resources,
        previous_run=prev_run,
        trigger_reason=f"New {priority} incident {created['incident_id']}",
    )
    firebase_service.save_optimization_run(opt_run.model_dump())
    firebase_service.add_notification(
        ntype="NEW_INCIDENT",
        severity="CRITICAL" if priority == "CRITICAL" else "WARNING",
        title=f"New {priority} Incident: {created['incident_id']}",
        message=(
            f"{created['title']} ({final_category.upper()}, {round(ai_result.confidence * 100)}% AI confidence). "
            + (f"Possible duplicate of {dup_id}. " if dup_id else "")
            + "Optimization recommendations ready for human approval."
        ),
        incident_id=created["incident_id"],
    )

    return IncidentResponse(**created)


@router.get("", response_model=List[IncidentResponse])
@router.get("/", response_model=List[IncidentResponse], include_in_schema=False)
def list_incidents(
    status_filter: Optional[str] = Query(default=None, alias="status"),
    category: Optional[str] = Query(default=None),
    priority: Optional[str] = Query(default=None),
):
    """List incidents sorted by urgency and recency with optional filters."""
    items = firebase_service.list_incidents(status=status_filter, category=category, priority=priority)
    return [IncidentResponse(**item) for item in items]


@router.get("/{incident_id}", response_model=IncidentResponse)
def get_incident(incident_id: str):
    """Fetch a single incident by ID."""
    item = firebase_service.get_incident(incident_id)
    if item is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Incident {incident_id} not found.",
        )
    return IncidentResponse(**item)


@router.post("/{incident_id}/accept", response_model=IncidentResponse)
def accept_incident(
    incident_id: str,
    current_user: AuthUser = Depends(require_roles("responder", "admin")),
):
    """Accept an incident as an authorized responder (RBAC protected)."""
    existing = firebase_service.get_incident(incident_id)
    if existing is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Incident {incident_id} not found.",
        )
    if str(existing.get("status", "")).upper() in ("RESOLVED", "CLOSED"):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Cannot accept an incident that is already resolved.",
        )

    updated = firebase_service.update_incident(
        incident_id,
        {
            "status": "ASSIGNED",
            "accepted_by_uid": current_user.uid,
            "accepted_by_name": current_user.name,
            "human_verified": True,
        },
    )
    return IncidentResponse(**updated)  # type: ignore[arg-type]


@router.patch("/{incident_id}/status", response_model=IncidentResponse)
def update_incident_status(
    incident_id: str,
    payload: IncidentStatusUpdateRequest,
    current_user: AuthUser = Depends(require_roles("responder", "admin")),
):
    """Update incident workflow status and release assigned resources on resolution."""
    existing = firebase_service.get_incident(incident_id)
    if existing is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Incident {incident_id} not found.",
        )

    # Normalize 1.0 status names to 2.0 standard if needed
    status_map = {
        "reported": "REPORTED",
        "accepted": "ASSIGNED",
        "en_route": "EN_ROUTE",
        "resolved": "RESOLVED",
    }
    normalized_status = status_map.get(payload.status, payload.status.upper())

    updates: dict = {"status": normalized_status}
    if payload.responder_notes is not None:
        updates["responder_notes"] = payload.responder_notes.strip()
    if payload.human_verified is not None:
        updates["human_verified"] = payload.human_verified
    if payload.category_override is not None:
        updates["category"] = payload.category_override.upper()
    if payload.priority_override is not None:
        updates["priority"] = payload.priority_override
    if not existing.get("accepted_by_uid"):
        updates["accepted_by_uid"] = current_user.uid
        updates["accepted_by_name"] = current_user.name

    updated = firebase_service.update_incident(incident_id, updates)

    # If incident is resolved/closed, free its assigned resource and trigger re-optimization
    if normalized_status in ("RESOLVED", "CLOSED") and existing.get("assigned_resource"):
        res_id = existing["assigned_resource"]
        firebase_service.update_resource(
            res_id,
            {"availability": "AVAILABLE", "current_assignment": None},
        )
        all_incidents = firebase_service.list_incidents()
        all_resources = firebase_service.list_resources()
        prev_run = firebase_service.get_latest_optimization_run()
        opt_run = run_ortools_optimization(
            incidents=all_incidents,
            resources=all_resources,
            previous_run=prev_run,
            trigger_reason=f"Incident {incident_id} resolved; {res_id} now AVAILABLE",
        )
        firebase_service.save_optimization_run(opt_run.model_dump())

    return IncidentResponse(**updated)  # type: ignore[arg-type]
