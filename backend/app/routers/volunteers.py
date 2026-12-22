"""Community Responder Network: Volunteer registration, verification, and safe assistance matching."""

from typing import List, Literal, Optional
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field

from app.auth import get_current_user, require_roles
from app.schemas import AuthUser
from app.services.firebase_service import firebase_service
from app.services.incident_intelligence import haversine_km

router = APIRouter(tags=["Community Volunteers"])

VolunteerCategory = Literal[
    "FIRST_AID",
    "EVACUATION_ASSISTANCE",
    "FOOD_WATER",
    "LOCAL_INFO",
    "DISASTER_RELIEF",
]
VolunteerStatus = Literal["AVAILABLE", "BUSY", "OFFLINE", "UNAVAILABLE"]

# Safety guard: Never assign dangerous rescue or invasive medical treatment to volunteers
SAFE_VOLUNTEER_INCIDENT_CATEGORIES = {"ACCIDENT", "TRAFFIC", "FLOOD", "MEDICAL", "FIRE"}


class VolunteerRegisterRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=80)
    phone: str = Field(..., min_length=6, max_length=30)
    email: Optional[str] = Field(default=None, max_length=120)
    categories: List[VolunteerCategory] = Field(..., min_length=1)
    latitude: Optional[float] = Field(default=None, ge=-90.0, le=90.0)
    longitude: Optional[float] = Field(default=None, ge=-180.0, le=180.0)
    availability: VolunteerStatus = "AVAILABLE"


class VolunteerUpdateRequest(BaseModel):
    availability: Optional[VolunteerStatus] = None
    latitude: Optional[float] = Field(default=None, ge=-90.0, le=90.0)
    longitude: Optional[float] = Field(default=None, ge=-180.0, le=180.0)


class VolunteerTaskActionRequest(BaseModel):
    incident_id: str
    action: Literal["ACCEPT", "DECLINE", "IN_PROGRESS", "COMPLETED"]


@router.get("")
@router.get("/", include_in_schema=False)
def list_volunteers():
    """List registered community volunteers."""
    return firebase_service.list_volunteers()


@router.post("/register", status_code=status.HTTP_201_CREATED)
def register_volunteer(
    payload: VolunteerRegisterRequest,
    current_user: AuthUser = Depends(get_current_user),
):
    """Register a community volunteer (starts unverified until operator verification)."""
    record = firebase_service.create_volunteer(
        {
            **payload.model_dump(),
            "uid": current_user.uid,
            "verified": False,
            "active_task_id": None,
            "task_status": None,
        }
    )
    firebase_service.add_notification(
        ntype="VOLUNTEER_REGISTERED",
        severity="INFO",
        title=f"New Volunteer: {record['name']}",
        message=f"Registered for {', '.join(record['categories'])}. Pending verification.",
    )
    return record


@router.post("/{volunteer_id}/verify")
def verify_volunteer(
    volunteer_id: str,
    _: AuthUser = Depends(require_roles("admin", "responder")),
):
    """Verify a community volunteer so they can receive safe assistance requests."""
    updated = firebase_service.update_volunteer(volunteer_id, {"verified": True})
    if not updated:
        raise HTTPException(status_code=404, detail="Volunteer not found.")
    return updated


@router.patch("/{volunteer_id}")
def update_volunteer(
    volunteer_id: str,
    payload: VolunteerUpdateRequest,
    _: AuthUser = Depends(get_current_user),
):
    """Update volunteer availability or shared GPS coordinates."""
    updates = {k: v for k, v in payload.model_dump().items() if v is not None}
    updated = firebase_service.update_volunteer(volunteer_id, updates)
    if not updated:
        raise HTTPException(status_code=404, detail="Volunteer not found.")
    return updated


@router.get("/{volunteer_id}/requests")
def get_eligible_requests(volunteer_id: str):
    """Return safe community assistance requests for a verified volunteer."""
    vol = firebase_service.get_volunteer(volunteer_id)
    if not vol:
        raise HTTPException(status_code=404, detail="Volunteer not found.")
    if not vol.get("verified"):
        return []

    incidents = firebase_service.list_incidents()
    eligible = []
    for inc in incidents:
        status_up = str(inc.get("status", "")).upper()
        cat_up = str(inc.get("category", "")).upper()
        if status_up in ("RESOLVED", "CLOSED") or cat_up not in SAFE_VOLUNTEER_INCIDENT_CATEGORIES:
            continue
        dist = None
        if vol.get("latitude") is not None and vol.get("longitude") is not None:
            dist = round(
                haversine_km(
                    float(vol["latitude"]),
                    float(vol["longitude"]),
                    float(inc["latitude"]),
                    float(inc["longitude"]),
                ),
                2,
            )
        eligible.append(
            {
                "incident_id": inc.get("incident_id") or inc.get("id"),
                "title": inc["title"],
                "category": cat_up,
                "priority": inc.get("priority", "MEDIUM"),
                "distance_km": dist,
                "safe_support_role": (
                    "First-Aid / Crowd Support"
                    if "FIRST_AID" in vol.get("categories", [])
                    else "Food, Water & Local Info Support"
                ),
            }
        )
    return eligible


@router.post("/{volunteer_id}/respond")
def respond_to_request(
    volunteer_id: str,
    payload: VolunteerTaskActionRequest,
    _: AuthUser = Depends(get_current_user),
):
    """Accept, decline, or update status of a community assistance task."""
    vol = firebase_service.get_volunteer(volunteer_id)
    if not vol:
        raise HTTPException(status_code=404, detail="Volunteer not found.")
    if not vol.get("verified"):
        raise HTTPException(status_code=403, detail="Only verified volunteers can accept requests.")

    if payload.action == "ACCEPT":
        updates = {"active_task_id": payload.incident_id, "task_status": "ACCEPTED", "availability": "BUSY"}
    elif payload.action == "DECLINE":
        updates = {"active_task_id": None, "task_status": "DECLINED"}
    elif payload.action == "IN_PROGRESS":
        updates = {"task_status": "IN_PROGRESS"}
    else:
        updates = {"active_task_id": None, "task_status": "COMPLETED", "availability": "AVAILABLE"}

    return firebase_service.update_volunteer(volunteer_id, updates)
