"""Constraint-Based Resource Optimization & Dynamic Reallocation Engine (Google OR-Tools)."""

from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple

from ortools.linear_solver import pywraplp

from app.schemas import (
    OptimizationRunResponse,
    PriorityLevel,
    ReallocationChange,
    RecommendedAssignment,
    UnassignedIncidentInfo,
)
from app.services.incident_intelligence import haversine_km

PRIORITY_WEIGHTS: Dict[str, float] = {
    "CRITICAL": 10.0,
    "HIGH": 5.0,
    "MEDIUM": 2.0,
    "LOW": 1.0,
}

COMPATIBLE_RESOURCES: Dict[str, set[str]] = {
    "MEDICAL": {"AMBULANCE", "MEDICAL_TEAM", "HOSPITAL"},
    "FIRE": {"FIRE_UNIT", "RESCUE_TEAM"},
    "ACCIDENT": {"AMBULANCE", "RESCUE_TEAM", "MEDICAL_TEAM", "FIRE_UNIT"},
    "FLOOD": {"RESCUE_TEAM", "FIRE_UNIT", "MEDICAL_TEAM"},
    "TRAFFIC": {"RESCUE_TEAM", "FIRE_UNIT"},
}

PRIMARY_CAPABILITY_BONUS: Dict[Tuple[str, str], float] = {
    ("MEDICAL", "AMBULANCE"): 3.0,
    ("MEDICAL", "MEDICAL_TEAM"): 2.0,
    ("FIRE", "FIRE_UNIT"): 3.0,
    ("ACCIDENT", "AMBULANCE"): 3.0,
    ("ACCIDENT", "RESCUE_TEAM"): 2.0,
    ("FLOOD", "RESCUE_TEAM"): 3.0,
    ("TRAFFIC", "RESCUE_TEAM"): 2.5,
}


def estimate_travel_time_min(distance_km: float) -> float:
    """Estimate urban emergency response travel time (minutes) at ~30 km/h + 2 min prep."""
    return round(distance_km * 2.0 + 2.0, 1)


def run_ortools_optimization(
    incidents: List[Dict[str, Any]],
    resources: List[Dict[str, Any]],
    previous_run: Optional[Dict[str, Any]] = None,
    trigger_reason: str = "Manual optimization run",
) -> OptimizationRunResponse:
    """Solve multi-objective, capacity-aware resource allocation MIP using Google OR-Tools CBC."""
    active_unassigned = [
        inc
        for inc in incidents
        if str(inc.get("status", "")).upper() in ("REPORTED", "UNDER_REVIEW", "APPROVED")
        and not inc.get("assigned_resource")
    ]

    available_resources = [
        res
        for res in resources
        if str(res.get("availability", "")).upper() == "AVAILABLE"
        and int(res.get("capacity", 1)) > 0
    ]

    unavailable_resource_ids = [
        str(res.get("resource_id"))
        for res in resources
        if str(res.get("availability", "")).upper() != "AVAILABLE"
    ]

    solver = pywraplp.Solver.CreateSolver("CBC")
    if solver is None:
        raise RuntimeError("OR-Tools CBC solver could not be initialized.")

    x: Dict[Tuple[int, int], pywraplp.Variable] = {}
    covered: Dict[int, pywraplp.Variable] = {}
    patients_unmet: Dict[int, pywraplp.Variable] = {}
    pair_metrics: Dict[Tuple[int, int], Tuple[float, float, float]] = {}

    for i, inc in enumerate(active_unassigned):
        covered[i] = solver.BoolVar(f"covered_{i}")
        people = int(inc.get("people_affected") or 1)
        patients_unmet[i] = solver.NumVar(0.0, float(people), f"unmet_{i}")

        inc_cat = str(inc.get("category") or inc.get("ai_classification", {}).get("predicted_category", "accident")).upper()
        allowed_cats = COMPATIBLE_RESOURCES.get(inc_cat, {"RESCUE_TEAM", "AMBULANCE"})

        for r, res in enumerate(available_resources):
            res_cat = str(res.get("category", "")).upper()
            if res_cat not in allowed_cats:
                continue

            dist_km = haversine_km(
                float(inc["latitude"]),
                float(inc["longitude"]),
                float(res["latitude"]),
                float(res["longitude"]),
            )
            travel_min = estimate_travel_time_min(dist_km)
            bonus = PRIMARY_CAPABILITY_BONUS.get((inc_cat, res_cat), 0.5)
            x[(i, r)] = solver.BoolVar(f"x_{i}_{r}")
            pair_metrics[(i, r)] = (round(dist_km, 2), travel_min, bonus)

    # Constraint 1: covered[i] == 1 iff at least 1 resource assigned; allow >1 only when people > patient_capacity
    for i, inc in enumerate(active_unassigned):
        vars_for_i = [x[(i, r)] for r in range(len(available_resources)) if (i, r) in x]
        people = int(inc.get("people_affected") or 1)
        if vars_for_i:
            solver.Add(covered[i] <= sum(vars_for_i))
            # Allow multiple units only when single-unit patient_capacity is insufficient
            max_units = 2 if people > 2 else 1
            solver.Add(sum(vars_for_i) <= max_units)
            cap_sum = sum(
                int(available_resources[r].get("patient_capacity", 4)) * x[(i, r)]
                for r in range(len(available_resources))
                if (i, r) in x
            )
            solver.Add(patients_unmet[i] >= people - cap_sum)
        else:
            solver.Add(covered[i] == 0)
            solver.Add(patients_unmet[i] == people)

    # Constraint 2: Each resource respects its incident capacity (no double allocation)
    for r, res in enumerate(available_resources):
        vars_for_r = [x[(i, r)] for i in range(len(active_unassigned)) if (i, r) in x]
        if vars_for_r:
            cap = int(res.get("capacity", 1))
            solver.Add(sum(vars_for_r) <= cap)

    # Multi-objective: prioritize highest urgency_score + priority tier, cover primary incidents first,
    # then minimize patient capacity shortfall, and minimize travel time.
    objective = solver.Objective()
    for i, inc in enumerate(active_unassigned):
        prio = str(inc.get("priority", "MEDIUM")).upper()
        urg_score = float(inc.get("urgency_score", 50))
        # Combine tier weight and normalized urgency_score so higher urgency_score strictly wins
        weight = PRIORITY_WEIGHTS.get(prio, 2.0) * (1.0 + urg_score / 100.0)

        # Uncovered incident penalty (primary objective)
        objective.SetCoefficient(covered[i], -1000.0 * weight)
        # Capacity shortfall penalty (secondary objective — triggers 2nd ambulance only if spare capacity exists)
        objective.SetCoefficient(patients_unmet[i], 25.0 * weight)

        for r in range(len(available_resources)):
            if (i, r) in x:
                _, travel_min, bonus = pair_metrics[(i, r)]
                cost = max(0.5, (travel_min - bonus))
                objective.SetCoefficient(x[(i, r)], cost)

    objective.SetMinimization()
    status = solver.Solve()

    recommended: List[RecommendedAssignment] = []
    unassigned_list: List[UnassignedIncidentInfo] = []

    if status in (pywraplp.Solver.OPTIMAL, pywraplp.Solver.FEASIBLE):
        for i, inc in enumerate(active_unassigned):
            inc_id = str(inc.get("incident_id") or inc.get("id"))
            inc_cat = str(inc.get("category") or inc.get("ai_classification", {}).get("predicted_category", "accident")).upper()
            prio: PriorityLevel = str(inc.get("priority", "MEDIUM")).upper()  # type: ignore[assignment]
            people = int(inc.get("people_affected") or 1)

            assigned_indices = [
                r for r in range(len(available_resources))
                if (i, r) in x and x[(i, r)].solution_value() > 0.5
            ]

            if assigned_indices:
                total_assigned_cap = sum(int(available_resources[r].get("patient_capacity", 4)) for r in assigned_indices)
                cap_warning = (
                    f"Capacity limitation: {people} people affected exceeds assigned capacity ({total_assigned_cap}); additional unit needed."
                    if people > total_assigned_cap
                    else None
                )
                for r_idx in assigned_indices:
                    res = available_resources[r_idx]
                    dist_km, travel_min, bonus = pair_metrics[(i, r_idx)]
                    res_pat_cap = int(res.get("patient_capacity", 4))

                    alternatives = []
                    for alt_r, alt_res in enumerate(available_resources):
                        if alt_r in assigned_indices or (i, alt_r) not in pair_metrics:
                            continue
                        alt_d, alt_t, _ = pair_metrics[(i, alt_r)]
                        alternatives.append(
                            f"{alt_res['name']} ({alt_d} km, ~{alt_t} min — higher travel/allocation cost)"
                        )

                    explanation_details = {
                        "why_selected": (
                            f"{res['name']} (patient capacity {res_pat_cap}) is AVAILABLE, compatible with {inc_cat}, "
                            f"and serves {people} affected people ({dist_km} km, ~{travel_min} min)."
                        ),
                        "why_alternatives_not_selected": alternatives[:3] or ["No closer compatible available alternatives."],
                        "distance_km": dist_km,
                        "estimated_travel_time_min": travel_min,
                        "patient_capacity": res_pat_cap,
                        "people_affected": people,
                        "capacity_warning": cap_warning,
                        "routing_note": "Straight-line Haversine distance & simulated urban travel speed (30 km/h + 2 min prep).",
                        "capability_match": f"Resource {res['category']} matches {inc_cat} (bonus +{bonus}).",
                        "urgency_contribution": f"Urgency {inc.get('urgency_score', 50)}/100 ({prio}).",
                        "constraints_applied": [
                            "Availability == AVAILABLE",
                            "Resource capacity limit respected",
                            f"Patient capacity ({res_pat_cap}) evaluated against {people} affected",
                            "Category-capability compatibility enforced",
                        ],
                    }

                    recommended.append(
                        RecommendedAssignment(
                            assignment_id=f"ASG-{uuid.uuid4().hex[:8].upper()}",
                            incident_id=inc_id,
                            incident_title=inc["title"],
                            incident_category=inc_cat,
                            incident_priority=prio,
                            resource_id=res["resource_id"],
                            resource_name=res["name"],
                            resource_category=res["category"],
                            distance_km=dist_km,
                            estimated_travel_time_min=travel_min,
                            explanation=(
                                f"{res['name']} recommended for {inc_id} ({people} affected, urgency {inc.get('urgency_score', 50)}/100): "
                                f"{dist_km} km away (~{travel_min} min ETA)."
                                + (f" Note: {cap_warning}" if cap_warning else "")
                            ),
                            explanation_details=explanation_details,
                            approval_status="PENDING_APPROVAL",
                            is_simulated=bool(res.get("is_simulated", True)),
                        )
                    )
            else:
                unassigned_list.append(
                    UnassignedIncidentInfo(
                        incident_id=inc_id,
                        title=inc["title"],
                        priority=prio,
                        reason=f"Waiting for available resources: higher-urgency incidents consumed all compatible units ({people} people affected, urgency {inc.get('urgency_score', 50)}/100).",
                    )
                )

    reallocation_changes: List[ReallocationChange] = []
    if previous_run:
        prev_map = {
            item["incident_id"]: item["resource_id"]
            for item in previous_run.get("recommended_assignments", [])
        }
        new_map = {item.incident_id: item.resource_id for item in recommended}
        for inc_id in sorted(set(prev_map.keys()) | set(new_map.keys())):
            prev_res = prev_map.get(inc_id)
            new_res = new_map.get(inc_id)
            if prev_res != new_res:
                if prev_res is None and new_res is not None:
                    reason = f"New recommendation {new_res} due to: {trigger_reason}"
                elif prev_res is not None and new_res is None:
                    reason = f"Previous recommendation {prev_res} no longer feasible ({trigger_reason})"
                else:
                    reason = f"Re-routed from {prev_res} to {new_res} ({trigger_reason})"
                reallocation_changes.append(
                    ReallocationChange(
                        incident_id=inc_id,
                        previous_resource_id=prev_res,
                        new_resource_id=new_res,
                        reason_for_change=reason,
                    )
                )

    avg_eta = (
        round(sum(a.estimated_travel_time_min for a in recommended) / len(recommended), 1)
        if recommended
        else 0.0
    )
    served_inc_count = len({a.incident_id for a in recommended})
    served_ratio = served_inc_count / len(active_unassigned) if active_unassigned else 1.0
    opt_score = round(max(0.0, min(100.0, served_ratio * 100.0 - avg_eta * 0.5)), 1)

    return OptimizationRunResponse(
        run_id=f"OPT-{uuid.uuid4().hex[:8].upper()}",
        trigger_reason=trigger_reason,
        created_at=datetime.now(timezone.utc).isoformat(),
        optimization_score=opt_score,
        avg_estimated_response_time_min=avg_eta,
        recommended_assignments=recommended,
        unassigned_incidents=unassigned_list,
        unavailable_resources=unavailable_resource_ids,
        reallocation_changes=reallocation_changes,
        methodology=(
            "Google OR-Tools CBC Mixed-Integer Linear Program prioritizing urgency_score and priority tiers, "
            "enforcing resource availability, compatibility, and patient capacity constraints."
        ),
        human_approval_required=True,
    )
