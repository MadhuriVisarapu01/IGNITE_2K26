"""Hackathon Simulation Mode endpoints for live demonstrations."""

import random
from typing import Dict, List
from fastapi import APIRouter, Depends, HTTPException, status

from app.auth import require_roles
from app.schemas import AuthUser, IncidentResponse, OptimizationRunResponse
from app.services.ai_service import classify_incident
from app.services.firebase_service import firebase_service
from app.services.incident_intelligence import assess_urgency
from app.services.optimization_service import run_ortools_optimization

router = APIRouter(tags=["Simulation"])

SCENARIOS: Dict[str, Dict] = {
    "accident": {
        "title": "Simulated Multi-Vehicle Pileup on Outer Ring Road",
        "description": "Three vehicles collided near the flyover ramp, driver trapped inside cabin and debris blocking two lanes.",
        "latitude": 12.9742,
        "longitude": 77.6088,
        "location_address": "Outer Ring Road Flyover (Simulated)",
        "category_override": None,
    },
    "fire": {
        "title": "Simulated Commercial Warehouse Fire",
        "description": "Thick black smoke and flames engulfing the second floor storage unit, gas cylinders nearby.",
        "latitude": 12.9685,
        "longitude": 77.5965,
        "location_address": "Industrial Estate Block B (Simulated)",
        "category_override": None,
    },
    "medical": {
        "title": "Simulated Cardiac Emergency at Transit Hub",
        "description": "Commuter collapsed on the platform, unconscious with suspected cardiac arrest and not breathing.",
        "latitude": 12.9801,
        "longitude": 77.6042,
        "location_address": "Central Metro Concourse (Simulated)",
        "category_override": None,
    },
    "flood": {
        "title": "Simulated Flash Flood Submerging Underpass",
        "description": "Severe waterlogging and flash flood submerged the railway underpass, two cars stranded in deep water.",
        "latitude": 12.9618,
        "longitude": 77.6140,
        "location_address": "Domlur Underpass (Simulated)",
        "category_override": "flood",
    },
    "critical": {
        "title": "Simulated CRITICAL Gas Leak & Explosion Hazard",
        "description": "Major LPG pipeline gas leak with sparks and collapsed wall near crowded market, people trapped.",
        "latitude": 12.9768,
        "longitude": 77.5985,
        "location_address": "City Market Avenue (Simulated)",
        "category_override": None,
    },
}


def _spawn_scenario(scenario_key: str) -> Dict:
    tpl = SCENARIOS[scenario_key]
    # Slight jitter so repeated simulations don't overlap identically on map
    lat = round(tpl["latitude"] + random.uniform(-0.004, 0.004), 5)
    lng = round(tpl["longitude"] + random.uniform(-0.004, 0.004), 5)

    ai = classify_incident(tpl["description"])
    cat = tpl["category_override"] or ai.predicted_category
    prio, score, indicators = assess_urgency(tpl["description"], cat, ai.confidence)
    if scenario_key == "critical":
        prio = "CRITICAL"
        score = max(score, 92)

    created = firebase_service.create_incident(
        {
            "title": tpl["title"],
            "description": tpl["description"],
            "category": cat.upper(),
            "priority": prio,
            "urgency_score": score,
            "urgency_indicators": indicators,
            "latitude": lat,
            "longitude": lng,
            "location_address": tpl["location_address"],
            "ai_classification": ai.model_dump(),
            "ai_confidence": ai.confidence,
            "human_verified": False,
            "assigned_resource": None,
            "image_urls": [],
            "is_simulated": True,
            "reporter_uid": "simulation-engine",
            "reporter_name": "Simulation Engine",
            "reporter_phone": None,
        }
    )
    return created


@router.post("/generate/{scenario}", response_model=List[IncidentResponse])
def generate_simulation_incident(
    scenario: str,
    _: AuthUser = Depends(require_roles("admin", "responder")),
):
    """Generate simulated emergency incident(s) and trigger OR-Tools re-optimization."""
    key = scenario.lower()
    created_list: List[Dict] = []

    if key == "multiple":
        for k in ("accident", "fire", "medical", "flood"):
            created_list.append(_spawn_scenario(k))
    elif key in SCENARIOS:
        created_list.append(_spawn_scenario(key))
    else:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unknown simulation scenario '{scenario}'.",
        )

    incidents = firebase_service.list_incidents()
    resources = firebase_service.list_resources()
    prev_run = firebase_service.get_latest_optimization_run()
    opt = run_ortools_optimization(
        incidents=incidents,
        resources=resources,
        previous_run=prev_run,
        trigger_reason=f"Simulated {key} incident(s) generated",
    )
    firebase_service.save_optimization_run(opt.model_dump())
    firebase_service.add_notification(
        ntype="SIMULATION_EVENT",
        severity="CRITICAL" if key == "critical" else "WARNING",
        title=f"Simulation: {key.upper()} Generated",
        message=f"Created {len(created_list)} simulated incident(s) and re-ran OR-Tools optimization.",
    )
    return [IncidentResponse(**item) for item in created_list]


@router.post("/resource-failure", response_model=OptimizationRunResponse)
def simulate_resource_failure(
    _: AuthUser = Depends(require_roles("admin", "responder")),
):
    """Mark an available primary resource as UNAVAILABLE and dynamically re-optimize."""
    resources = firebase_service.list_resources()
    target = next(
        (r for r in resources if r.get("availability") == "AVAILABLE" and r.get("category") != "HOSPITAL"),
        None,
    )
    if target is None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="No available field resources left to simulate failure.",
        )

    firebase_service.update_resource(target["resource_id"], {"availability": "UNAVAILABLE"})
    incidents = firebase_service.list_incidents()
    updated_resources = firebase_service.list_resources()
    prev_run = firebase_service.get_latest_optimization_run()

    opt = run_ortools_optimization(
        incidents=incidents,
        resources=updated_resources,
        previous_run=prev_run,
        trigger_reason=f"Simulated failure of {target['resource_id']} ({target['name']})",
    )
    firebase_service.save_optimization_run(opt.model_dump())
    firebase_service.add_notification(
        ntype="RESOURCE_FAILURE",
        severity="CRITICAL",
        title=f"Simulated Failure: {target['resource_id']}",
        message=f"{target['name']} marked UNAVAILABLE. Dynamic re-optimization recalculated {len(opt.reallocation_changes)} changes.",
    )
    return opt


@router.post("/reset")
def reset_simulation(
    _: AuthUser = Depends(require_roles("admin", "responder")),
):
    """Reset local simulation state to clean seeded baseline."""
    firebase_service.reset_simulation()
    return {"status": "reset", "message": "Simulation data reset to baseline."}


@router.post("/multi-accident-scenario")
def load_four_accident_three_ambulance_scenario(
    _: AuthUser = Depends(require_roles("admin", "responder")),
):
    """Spawn the 4 simultaneous accidents (5, 4, 3, 2 affected) & 3 ambulances benchmark."""
    from app.services.urgency_engine import compute_weighted_urgency

    # Reset and replace with clean 4-accident / 3-ambulance scenario
    firebase_service.reset_simulation()
    store = firebase_service._read_store() if not firebase_service.is_firebase_active else None
    if store is not None:
        store["incidents"] = []
        store["resources"] = [
            {"resource_id": "AMB-01", "name": "Ambulance 1 (Simulated)", "category": "AMBULANCE", "latitude": 12.9760, "longitude": 77.6010, "availability": "AVAILABLE", "capacity": 1, "patient_capacity": 5, "capabilities": ["ALS", "TRAUMA"], "current_assignment": None, "is_simulated": True, "updated_at": "2026-12-23T00:00:00Z"},
            {"resource_id": "AMB-02", "name": "Ambulance 2 (Simulated)", "category": "AMBULANCE", "latitude": 12.9700, "longitude": 77.5960, "availability": "AVAILABLE", "capacity": 1, "patient_capacity": 5, "capabilities": ["ALS", "TRAUMA"], "current_assignment": None, "is_simulated": True, "updated_at": "2026-12-23T00:00:00Z"},
            {"resource_id": "AMB-03", "name": "Ambulance 3 (Simulated)", "category": "AMBULANCE", "latitude": 12.9650, "longitude": 77.6080, "availability": "AVAILABLE", "capacity": 1, "patient_capacity": 5, "capabilities": ["BLS", "TRAUMA"], "current_assignment": None, "is_simulated": True, "updated_at": "2026-12-23T00:00:00Z"},
        ]
        firebase_service._write_store(store)

    accidents = [
        ("Accident 1 - Location A", "Multiple vehicles involved in a road accident at Location A.", 12.9756, 77.6020, "Location A", 5),
        ("Accident 2 - Location B", "Two vehicles collided at Location B intersection.", 12.9710, 77.5970, "Location B", 4),
        ("Accident 3 - Location C", "Motorcycle and car collision at Location C.", 12.9660, 77.6070, "Location C", 3),
        ("Accident 4 - Location D", "Minor vehicle collision at Location D.", 12.9610, 77.6140, "Location D", 2),
    ]
    created_ids = []
    for title, desc, lat, lng, addr, ppl in accidents:
        ai = classify_incident(desc)
        urg = compute_weighted_urgency(desc, "ACCIDENT", ai.confidence, people_affected=ppl)
        created = firebase_service.create_incident(
            {
                "title": title,
                "description": desc,
                "category": "ACCIDENT",
                "priority": urg["priority"],
                "urgency_score": urg["urgency_score"],
                "urgency_indicators": urg["urgency_indicators"],
                "urgency_factors": urg["urgency_factors"],
                "missing_factors": urg["missing_factors"],
                "people_affected": ppl,
                "verified_critical_condition": False,
                "latitude": lat,
                "longitude": lng,
                "location_address": addr,
                "ai_classification": ai.model_dump(),
                "ai_confidence": ai.confidence,
                "human_verified": False,
                "assigned_resource": None,
                "image_urls": [],
                "is_simulated": True,
                "reporter_uid": "simulation-engine",
                "reporter_name": "Simulation Engine",
            }
        )
        created_ids.append(created["incident_id"])

    opt = run_ortools_optimization(
        incidents=firebase_service.list_incidents(),
        resources=firebase_service.list_resources(),
        trigger_reason="4-Accident / 3-Ambulance Scenario Initialized",
    )
    firebase_service.save_optimization_run(opt.model_dump())
    return {"created_incidents": created_ids, "optimization": opt}
