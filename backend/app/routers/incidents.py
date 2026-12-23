"""Incident reporting, AI classification, automation engine, and responder workflow endpoints."""

import csv
import io
import json
from typing import List, Literal, Optional
from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from pydantic import BaseModel

from app.auth import get_current_user, require_roles
from app.schemas import (
    AIClassificationSchema,
    AuthUser,
    ClassifyPreviewRequest,
    IncidentCreateRequest,
    IncidentCondition,
    IncidentResponse,
    IncidentStatusUpdateRequest,
    PriorityLevel,
)
from app.services.ai_service import classify_incident
from app.services.firebase_service import firebase_service
from app.services.incident_intelligence import detect_potential_duplicate
from app.services.optimization_service import run_ortools_optimization
from app.services.urgency_engine import compute_weighted_urgency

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
    """Event-driven incident creation with offline idempotency, AI triage, duplicate check, and OR-Tools optimization."""
    if payload.client_report_id:
        existing_by_client = firebase_service.get_incident_by_client_id(payload.client_report_id)
        if existing_by_client:
            return IncidentResponse(**existing_by_client)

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

    active_cfg = firebase_service.get_active_urgency_weights()
    active_weights = active_cfg["weights"] if active_cfg else None
    urg = compute_weighted_urgency(
        description=effective_description,
        category=final_category,
        ai_confidence=ai_result.confidence,
        weights=active_weights,
        people_affected=payload.people_affected,
        visual_indicators=visual_indicators,
        verified_critical_condition=payload.verified_critical_condition,
        incident_conditions=list(payload.incident_conditions),
        conditions_medically_verified=False,
    )
    priority = urg["priority"]
    urgency_score = urg["urgency_score"]
    urgency_indicators = urg["urgency_indicators"]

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
        "urgency_factors": urg["urgency_factors"],
        "missing_factors": urg["missing_factors"],
        "people_affected": payload.people_affected,
        "verified_critical_condition": payload.verified_critical_condition,
        "incident_conditions": list(payload.incident_conditions),
        "conditions_medically_verified": False,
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
        "duplicate_status": "FLAGGED" if dup_id else None,
        "merged_into": None,
        "client_report_id": payload.client_report_id,
        "submitted_offline": payload.submitted_offline,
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
        target_role="responder",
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


class DuplicateActionRequest(BaseModel):
    action: Literal["confirm_duplicate", "keep_separate", "merge_reports"]
    notes: Optional[str] = None


@router.get("/duplicates", response_model=List[IncidentResponse])
def list_duplicate_candidates():
    """List incidents flagged as potential duplicates for operator review."""
    items = firebase_service.list_incidents()
    flagged = [i for i in items if i.get("potential_duplicate_of")]
    return [IncidentResponse(**i) for i in flagged]


@router.post("/{incident_id}/duplicate-action", response_model=IncidentResponse)
def resolve_duplicate_action(
    incident_id: str,
    payload: DuplicateActionRequest,
    current_user: AuthUser = Depends(require_roles("responder", "admin")),
):
    """Operator action on a flagged duplicate (Confirm Duplicate, Keep Separate, or Merge Reports)."""
    existing = firebase_service.get_incident(incident_id)
    if existing is None:
        raise HTTPException(status_code=404, detail=f"Incident {incident_id} not found.")

    updates: dict = {
        "responder_notes": (payload.notes or f"Duplicate review by {current_user.name}: {payload.action}").strip()
    }
    if payload.action == "confirm_duplicate":
        updates["duplicate_status"] = "CONFIRMED_DUPLICATE"
        updates["human_verified"] = True
    elif payload.action == "keep_separate":
        updates["duplicate_status"] = "KEPT_SEPARATE"
        updates["potential_duplicate_of"] = None
    elif payload.action == "merge_reports":
        updates["duplicate_status"] = "MERGED"
        updates["merged_into"] = existing.get("potential_duplicate_of")
        updates["status"] = "CLOSED"
        updates["human_verified"] = True

    updated = firebase_service.update_incident(incident_id, updates)
    return IncidentResponse(**updated)  # type: ignore[arg-type]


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


class IncidentEditRequest(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    priority: Optional[PriorityLevel] = None
    people_affected: Optional[int] = None
    verified_critical_condition: Optional[bool] = None
    incident_conditions: Optional[List[IncidentCondition]] = None
    conditions_medically_verified: Optional[bool] = None


_AP_DISTRICT_COORDS = {
    "krishna": (16.2160, 81.1498),
    "vizianagaram": (18.1067, 83.3956),
    "guntur": (16.3067, 80.4365),
    "srikakulam": (18.2949, 83.8938),
    "kakinada": (16.9891, 82.2475),
    "prakasam": (15.5057, 80.0499),
    "ntr": (16.5062, 80.6480),
    "visakhapatnam": (17.6868, 83.2185),
    "east godavari": (17.0005, 81.8040),
    "anakapalli": (17.6913, 83.0039),
}


def _parse_ap_or_standard_csv(raw: str) -> List[dict]:
    """Parse standard incident CSVs as well as multi-section AP emergency CSVs (FA/RA/DM)."""
    lines = raw.lstrip("\ufeff").splitlines()
    if not lines:
        return []

    first_row = next(csv.reader([lines[0]]), [])
    is_ap_format = bool(first_row and first_row[0].strip() in {"Incident_ID", "Accident_ID", "Disaster_ID", "Time"})
    if not is_ap_format:
        return list(csv.DictReader(io.StringIO(raw.lstrip("\ufeff"))))

    normalized: List[dict] = []
    current_headers: List[str] = []
    current_section = ""

    for line in lines:
        stripped = line.strip()
        if not stripped or stripped.replace(",", "") == "":
            continue
        row = next(csv.reader([line]), [])
        if not row:
            continue
        first = row[0].strip()
        if first == "Incident_ID":
            current_headers, current_section = row, "fire"
            continue
        if first == "Time":
            current_headers, current_section = row, ""
            continue
        if first == "Accident_ID":
            current_headers, current_section = row, "accident"
            continue
        if first == "Disaster_ID":
            current_headers, current_section = row, "disaster"
            continue
        if not current_section or len(row) != len(current_headers):
            continue

        item = dict(zip(current_headers, row))
        district = str(item.get("District") or "").strip()
        city = str(item.get("City_Town") or "").strip()
        coords = _AP_DISTRICT_COORDS.get(district.lower(), (16.5062, 80.6480))
        if current_section == "fire":
            title = f"Fire at {item.get('Location_Type', 'premises')} ({item.get('Incident_ID', '')})"
            desc = (
                f"Fire emergency at {item.get('Location_Type', 'premises')} in {city}, {district} "
                f"caused by {item.get('Probable_Cause', 'unknown cause')} (Severity: {item.get('Severity', 'Medium')})."
            )
            people = max(1, int(float(item.get("Injuries") or 0)) + int(float(item.get("Fatalities") or 0)) or 1)
        elif current_section == "accident":
            title = f"{item.get('Accident_Type', 'Road Accident')} ({item.get('Accident_ID', '')})"
            desc = (
                f"{item.get('Accident_Type', 'Road accident')} on {item.get('Road_Type', 'road')} in {city}, {district} "
                f"involving {item.get('Primary_Vehicle_Type', 'vehicle')} due to {item.get('Probable_Cause', 'unknown')}."
            )
            people = max(1, int(float(item.get("Injured_Persons") or 0)) + int(float(item.get("Fatalities") or 0)) or 1)
        else:
            title = f"{item.get('Disaster_Type', 'Disaster')} ({item.get('Disaster_ID', '')})"
            desc = (
                f"{item.get('Disaster_Type', 'Disaster')} in {city}, {district} affecting "
                f"{item.get('Infrastructure_Affected', 'area')} under {item.get('Weather_Conditions', 'adverse')} conditions."
            )
            people = max(1, int(float(item.get("People_Affected") or 1)))

        normalized.append({
            "title": title,
            "description": desc,
            "latitude": coords[0],
            "longitude": coords[1],
            "location_address": f"{city}, {district}, Andhra Pradesh".strip(", "),
            "people_affected": people,
        })
    return normalized


@router.post("/import")
async def import_incidents(
    file: UploadFile = File(...),
    current_user: AuthUser = Depends(require_roles("responder", "admin")),
):
    """Bulk import incidents from CSV or JSON, handling missing, invalid, and duplicate records."""
    raw = (await file.read()).decode("utf-8", errors="replace")
    filename = (file.filename or "").lower()
    records = []
    errors = []

    if filename.endswith(".json"):
        try:
            parsed = json.loads(raw)
            records = parsed if isinstance(parsed, list) else parsed.get("incidents", [])
        except Exception as exc:
            raise HTTPException(status_code=400, detail=f"Invalid JSON: {exc}") from exc
    elif filename.endswith(".csv"):
        records = _parse_ap_or_standard_csv(raw)
    else:
        raise HTTPException(status_code=400, detail="Only .csv and .json files are supported.")

    imported = []
    duplicates_flagged = 0
    for idx, row in enumerate(records, start=1):
        try:
            title = str(row.get("title") or "").strip()
            desc = str(row.get("description") or "").strip()
            lat = float(row.get("latitude"))
            lng = float(row.get("longitude"))
            if len(title) < 3 or len(desc) < 10 or not (-90 <= lat <= 90) or not (-180 <= lng <= 180):
                errors.append({"row": idx, "reason": "Missing or invalid title/description/coordinates"})
                continue
            req = IncidentCreateRequest(
                title=title,
                description=desc,
                latitude=lat,
                longitude=lng,
                location_address=row.get("location_address"),
                people_affected=int(row["people_affected"]) if row.get("people_affected") else None,
                is_simulated=True,
            )
            created = create_incident(req, current_user)
            imported.append(created.incident_id)
            if created.potential_duplicate_of:
                duplicates_flagged += 1
        except Exception as exc:
            errors.append({"row": idx, "reason": str(exc)})

    return {
        "total_rows": len(records),
        "imported_count": len(imported),
        "duplicates_flagged": duplicates_flagged,
        "skipped_invalid_count": len(errors),
        "imported_ids": imported,
        "errors": errors[:10],
    }


@router.patch("/{incident_id}", response_model=IncidentResponse)
def edit_incident(
    incident_id: str,
    payload: IncidentEditRequest,
    current_user: AuthUser = Depends(require_roles("responder", "admin")),
):
    """Edit incident details/priority and trigger dynamic re-optimization."""
    existing = firebase_service.get_incident(incident_id)
    if existing is None:
        raise HTTPException(status_code=404, detail=f"Incident {incident_id} not found.")

    updates: dict = {}
    if payload.title is not None:
        updates["title"] = payload.title.strip()
    if payload.description is not None:
        updates["description"] = payload.description.strip()
    if payload.priority is not None:
        updates["priority"] = payload.priority
    if payload.people_affected is not None:
        updates["people_affected"] = payload.people_affected
    if payload.verified_critical_condition is not None:
        updates["verified_critical_condition"] = payload.verified_critical_condition
    if payload.incident_conditions is not None:
        updates["incident_conditions"] = list(payload.incident_conditions)
    if payload.conditions_medically_verified is not None:
        updates["conditions_medically_verified"] = payload.conditions_medically_verified

    # Recalculate urgency score & priority when affected people, condition, or description changes
    if (
        payload.people_affected is not None
        or payload.verified_critical_condition is not None
        or payload.incident_conditions is not None
        or payload.conditions_medically_verified is not None
        or payload.description is not None
    ):
        active_cfg = firebase_service.get_active_urgency_weights()
        active_weights = active_cfg["weights"] if active_cfg else None
        urg = compute_weighted_urgency(
            description=updates.get("description", existing.get("description", "")),
            category=str(existing.get("category", "ACCIDENT")),
            ai_confidence=float(existing.get("ai_confidence", 0.7)),
            weights=active_weights,
            people_affected=updates.get("people_affected", existing.get("people_affected", 1)),
            verified_critical_condition=updates.get(
                "verified_critical_condition", existing.get("verified_critical_condition", False)
            ),
            incident_conditions=updates.get("incident_conditions", existing.get("incident_conditions", [])),
            conditions_medically_verified=updates.get(
                "conditions_medically_verified", existing.get("conditions_medically_verified", False)
            ),
        )
        updates["urgency_score"] = urg["urgency_score"]
        if payload.priority is None:
            updates["priority"] = urg["priority"]
        updates["urgency_indicators"] = urg["urgency_indicators"]
        updates["urgency_factors"] = urg["urgency_factors"]
        updates["missing_factors"] = urg["missing_factors"]

    updated = firebase_service.update_incident(incident_id, updates)
    all_incidents = firebase_service.list_incidents()
    all_resources = firebase_service.list_resources()
    prev_run = firebase_service.get_latest_optimization_run()
    opt = run_ortools_optimization(
        incidents=all_incidents,
        resources=all_resources,
        previous_run=prev_run,
        trigger_reason=f"Incident {incident_id} updated by {current_user.name}",
    )
    firebase_service.save_optimization_run(opt.model_dump())
    return IncidentResponse(**updated)  # type: ignore[arg-type]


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
    firebase_service.add_notification(
        ntype="INCIDENT_ACCEPTED",
        severity="INFO",
        title=f"Your Report {incident_id} Was Accepted",
        message=f"Responder {current_user.name} accepted your emergency report ({existing.get('title', '')}).",
        incident_id=incident_id,
        target_uid=existing.get("reporter_uid"),
        target_role="citizen",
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
