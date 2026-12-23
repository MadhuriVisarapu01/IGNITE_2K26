"""Pydantic schemas for RAKSHA AI 2.0 request validation and API responses."""

from __future__ import annotations

from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, Field, field_validator

# Support both 1.0 lowercase and 2.0 uppercase categories/statuses cleanly
IncidentCategory = Literal["accident", "fire", "medical", "traffic", "flood"]
PriorityLevel = Literal["CRITICAL", "HIGH", "MEDIUM", "LOW"]
IncidentCondition = Literal[
    "Minor Injuries",
    "Serious Injuries",
    "Critical Condition",
    "Unconscious Person",
]
IncidentStatus = Literal[
    "REPORTED",
    "UNDER_REVIEW",
    "APPROVED",
    "ASSIGNED",
    "EN_ROUTE",
    "RESOLVED",
    "CLOSED",
    # 1.0 backward-compatible statuses
    "reported",
    "accepted",
    "en_route",
    "resolved",
]
ResourceCategory = Literal[
    "AMBULANCE",
    "FIRE_UNIT",
    "RESCUE_TEAM",
    "MEDICAL_TEAM",
    "HOSPITAL",
]
ResourceAvailability = Literal["AVAILABLE", "ASSIGNED", "BUSY", "UNAVAILABLE", "MAINTENANCE"]
UserRole = Literal["citizen", "responder", "admin"]


class AIClassificationSchema(BaseModel):
    predicted_category: IncidentCategory
    confidence: float = Field(..., ge=0.0, le=1.0)
    probabilities: Dict[str, float]
    human_review_recommended: bool
    review_reason: Optional[str] = None
    model_version: str


class VisualAnalysisSchema(BaseModel):
    suggested_category: str
    confidence: float = Field(..., ge=0.0, le=1.0)
    generated_description: str
    visible_indicators: List[str]
    human_verification_required: bool = True
    uncertainty_note: str
    allow_manual_override: bool = True
    image_metadata: Dict[str, Any] = Field(default_factory=dict)


class IncidentCreateRequest(BaseModel):
    title: str = Field(..., min_length=3, max_length=120)
    description: Optional[str] = Field(default=None, max_length=2000)
    latitude: float = Field(..., ge=-90.0, le=90.0)
    longitude: float = Field(..., ge=-180.0, le=180.0)
    location_address: Optional[str] = Field(default=None, max_length=250)
    reporter_name: Optional[str] = Field(default=None, max_length=100)
    reporter_phone: Optional[str] = Field(default=None, max_length=30)
    category_override: Optional[str] = Field(default=None, max_length=30)
    image_urls: List[str] = Field(default_factory=list, max_length=5)
    visual_analysis: Optional[VisualAnalysisSchema] = None
    is_simulated: bool = False
    client_report_id: Optional[str] = Field(default=None, max_length=80)
    submitted_offline: bool = False
    people_affected: Optional[int] = Field(default=1, ge=1, le=10000)
    verified_critical_condition: bool = False
    incident_conditions: List[IncidentCondition] = Field(default_factory=list)

    @field_validator("title")
    @classmethod
    def strip_title(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Title cannot be blank or whitespace only.")
        return cleaned

    @field_validator("description")
    @classmethod
    def validate_description_if_present(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned if cleaned else None


class IncidentStatusUpdateRequest(BaseModel):
    status: IncidentStatus
    responder_notes: Optional[str] = Field(default=None, max_length=500)
    human_verified: Optional[bool] = None
    category_override: Optional[str] = None
    priority_override: Optional[PriorityLevel] = None


class ClassifyPreviewRequest(BaseModel):
    description: str = Field(..., min_length=5, max_length=2000)


class IncidentResponse(BaseModel):
    id: str
    incident_id: str
    title: str
    description: str
    category: str
    priority: PriorityLevel = "MEDIUM"
    urgency_score: int = 50
    urgency_indicators: List[str] = Field(default_factory=list)
    urgency_factors: Dict[str, float] = Field(default_factory=dict)
    missing_factors: List[str] = Field(default_factory=list)
    people_affected: Optional[int] = 1
    verified_critical_condition: bool = False
    incident_conditions: List[IncidentCondition] = Field(default_factory=list)
    conditions_medically_verified: bool = False
    latitude: float
    longitude: float
    location_address: Optional[str] = None
    status: str
    ai_classification: AIClassificationSchema
    ai_confidence: float = 0.0
    human_verified: bool = False
    assigned_resource: Optional[str] = None
    image_urls: List[str] = Field(default_factory=list)
    visual_analysis: Optional[VisualAnalysisSchema] = None
    potential_duplicate_of: Optional[str] = None
    duplicate_similarity: Optional[float] = None
    duplicate_status: Optional[str] = None
    merged_into: Optional[str] = None
    client_report_id: Optional[str] = None
    submitted_offline: bool = False
    cluster_id: Optional[str] = None
    reporter_uid: str
    reporter_name: str
    reporter_phone: Optional[str] = None
    accepted_by_uid: Optional[str] = None
    accepted_by_name: Optional[str] = None
    responder_notes: Optional[str] = None
    is_simulated: bool = False
    created_at: str
    updated_at: str
    simulated_dispatch_disclaimer: str = (
        "Hackathon Simulation Mode: Simulated community responders only. "
        "Does not dispatch real emergency services."
    )


class ResourceCreateRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=100)
    category: ResourceCategory
    latitude: float = Field(..., ge=-90.0, le=90.0)
    longitude: float = Field(..., ge=-180.0, le=180.0)
    availability: ResourceAvailability = "AVAILABLE"
    capacity: int = Field(default=1, ge=1, le=50)
    patient_capacity: int = Field(default=4, ge=1, le=50)
    capabilities: List[str] = Field(default_factory=list)
    is_simulated: bool = True


class ResourceUpdateRequest(BaseModel):
    availability: Optional[ResourceAvailability] = None
    latitude: Optional[float] = Field(default=None, ge=-90.0, le=90.0)
    longitude: Optional[float] = Field(default=None, ge=-180.0, le=180.0)
    capacity: Optional[int] = Field(default=None, ge=1, le=50)
    patient_capacity: Optional[int] = Field(default=None, ge=1, le=50)
    current_assignment: Optional[str] = None
    is_simulated: Optional[bool] = None


class ResourceResponse(BaseModel):
    resource_id: str
    name: str
    category: ResourceCategory
    latitude: float
    longitude: float
    availability: ResourceAvailability
    capacity: int
    patient_capacity: int = 4
    capabilities: List[str]
    current_assignment: Optional[str] = None
    is_simulated: bool = True
    updated_at: str


class RecommendedAssignment(BaseModel):
    assignment_id: str
    incident_id: str
    incident_title: str
    incident_category: str
    incident_priority: PriorityLevel
    resource_id: str
    resource_name: str
    resource_category: ResourceCategory
    distance_km: float
    estimated_travel_time_min: float
    explanation: str
    explanation_details: Dict[str, Any] = Field(default_factory=dict)
    approval_status: Literal[
        "RECOMMENDED",
        "PENDING_APPROVAL",
        "APPROVED",
        "REJECTED",
        "DISPATCHED",
        "COMPLETED",
        "CANCELLED",
    ] = "PENDING_APPROVAL"
    operator_decision_by: Optional[str] = None
    operator_decision_reason: Optional[str] = None
    operator_decision_at: Optional[str] = None
    is_simulated: bool = True


class UnassignedIncidentInfo(BaseModel):
    incident_id: str
    title: str
    priority: PriorityLevel
    reason: str


class ReallocationChange(BaseModel):
    incident_id: str
    previous_resource_id: Optional[str] = None
    new_resource_id: Optional[str] = None
    reason_for_change: str


class OptimizationRunResponse(BaseModel):
    run_id: str
    trigger_reason: str
    created_at: str
    optimization_score: float
    avg_estimated_response_time_min: float
    recommended_assignments: List[RecommendedAssignment]
    unassigned_incidents: List[UnassignedIncidentInfo]
    unavailable_resources: List[str]
    reallocation_changes: List[ReallocationChange] = Field(default_factory=list)
    methodology: str
    human_approval_required: bool = True


class NotificationResponse(BaseModel):
    id: str
    type: str
    severity: Literal["INFO", "WARNING", "CRITICAL"]
    title: str
    message: str
    incident_id: Optional[str] = None
    target_uid: Optional[str] = None
    target_role: Optional[str] = None
    read: bool = False
    created_at: str


class DemoLoginRequest(BaseModel):
    email: str = Field(..., min_length=3, max_length=120)
    name: str = Field(..., min_length=2, max_length=80)
    role: UserRole = "citizen"


class AuthUser(BaseModel):
    uid: str
    email: Optional[str] = None
    name: str
    role: UserRole
    auth_provider: Literal["firebase", "demo"]


class AuthSessionResponse(BaseModel):
    token: str
    user: AuthUser


class CategoryStat(BaseModel):
    category: str
    count: int


class StatusStat(BaseModel):
    status: str
    count: int


class PriorityStat(BaseModel):
    priority: str
    count: int


class TrendPoint(BaseModel):
    time_bucket: str
    count: int


class AnalyticsResponse(BaseModel):
    total_incidents: int
    active_incidents: int
    resolved_incidents: int
    critical_incidents: int = 0
    unassigned_incidents: int = 0
    human_review_count: int
    avg_confidence: float
    avg_estimated_response_time_min: float = 0.0
    resource_utilization_pct: float = 0.0
    assignment_success_rate_pct: float = 0.0
    simulated_count: int = 0
    live_count: int = 0
    by_category: List[CategoryStat]
    by_status: List[StatusStat]
    by_priority: List[PriorityStat] = Field(default_factory=list)
    trend_over_time: List[TrendPoint] = Field(default_factory=list)
