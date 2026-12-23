"""Transparent, configurable weighted Urgency Scoring Engine for RAKSHA AI 2.0."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from app.schemas import PriorityLevel

DEFAULT_URGENCY_WEIGHTS: Dict[str, float] = {
    "people_affected": 0.25,
    "severity": 0.30,
    "time_sensitivity": 0.15,
    "risk_level": 0.15,
    "incident_category": 0.10,
    "location_accessibility": 0.05,
}

CRITICAL_TERMS = {
    "trapped", "explosion", "unconscious", "not breathing", "cardiac",
    "heart attack", "stroke", "arterial", "engulfed", "submerged",
    "collapsed", "gas leak", "bleeding", "seizure", "life-threatening",
}

HIGH_TERMS = {
    "fire", "flames", "smoke", "collision", "overturned", "injured",
    "fracture", "chest pain", "flood", "blocked", "ambulance", "crash",
}


def validate_weights(weights: Dict[str, float]) -> Dict[str, float]:
    """Validate that all 6 factors exist, are non-negative, and sum to 1.0 (100%)."""
    required = set(DEFAULT_URGENCY_WEIGHTS.keys())
    if set(weights.keys()) != required:
        raise ValueError(f"Weights must contain exactly: {', '.join(sorted(required))}")
    for k, v in weights.items():
        if v < 0 or v > 1:
            raise ValueError(f"Weight for '{k}' must be between 0 and 1.")
    total = round(sum(weights.values()), 4)
    if abs(total - 1.0) > 0.01:
        raise ValueError(f"Weights must sum to 100% (1.0). Current sum: {total:.2%}")
    return {k: round(float(v), 4) for k, v in weights.items()}


def compute_weighted_urgency(
    description: str,
    category: str,
    ai_confidence: float,
    weights: Optional[Dict[str, float]] = None,
    people_affected: Optional[int] = None,
    accessibility_score: Optional[float] = None,
    visual_indicators: Optional[List[str]] = None,
    verified_critical_condition: bool = False,
    incident_conditions: Optional[List[str]] = None,
    conditions_medically_verified: bool = False,
) -> Dict[str, Any]:
    """Compute Urgency Score = Sum(Factor Score * Factor Weight), normalized 0-100.

    Never invents missing information: explicitly reports unavailable factors.
    """
    w = weights or DEFAULT_URGENCY_WEIGHTS
    text = (description or "").lower()
    cat_up = (category or "ACCIDENT").upper()

    missing_factors: List[str] = []
    indicators: List[str] = []

    # 1. Severity (0-100)
    matched_crit = [kw for kw in CRITICAL_TERMS if kw in text]
    matched_high = [kw for kw in HIGH_TERMS if kw in text]
    if verified_critical_condition:
        severity_score = 100.0
        indicators.append("Verified life-threatening medical condition")
    elif matched_crit:
        severity_score = min(98.0, 82.0 + 5.0 * len(matched_crit))
        indicators.append(f"Critical severity cues: {', '.join(matched_crit[:3])}")
    elif matched_high:
        severity_score = min(80.0, 58.0 + 5.0 * len(matched_high))
        indicators.append(f"High severity cues: {', '.join(matched_high[:3])}")
    else:
        severity_score = 45.0

    if visual_indicators and any(
        any(t in v.lower() for t in ("flame", "smoke", "flood", "collision"))
        for v in visual_indicators
    ):
        severity_score = min(100.0, severity_score + 8.0)
        indicators.append("Visual hazard indicator confirmed in image")

    # Apply Incident Condition indicators (distinguishing citizen-reported vs medically verified)
    conds = incident_conditions or []
    if conds:
        source_label = "Medically verified" if conditions_medically_verified else "Citizen-reported (unverified)"
        indicators.append(f"{source_label} conditions: {', '.join(conds)}")
        if "Unconscious Person" in conds or "Critical Condition" in conds:
            boost = 28.0 if conditions_medically_verified else 18.0
            severity_score = min(100.0, max(severity_score, 72.0) + boost * 0.6)
        elif "Serious Injuries" in conds:
            severity_score = min(100.0, severity_score + (16.0 if conditions_medically_verified else 10.0))
        elif "Minor Injuries" in conds:
            severity_score = min(100.0, severity_score + 4.0)

    # 2. People affected (0-100) — never invent if unknown
    if people_affected is not None and people_affected >= 1:
        people_score = min(100.0, 35.0 + people_affected * 10.0)
        indicators.append(f"People affected: {people_affected}")
    else:
        people_score = 35.0
        missing_factors.append("people_affected (not reported; neutral baseline 35/100 used)")

    # 3. Time sensitivity (0-100)
    if verified_critical_condition or matched_crit or (
        conds and ("Unconscious Person" in conds or "Critical Condition" in conds)
    ):
        time_score = 98.0 if (verified_critical_condition or conditions_medically_verified or matched_crit) else 86.0
    elif cat_up in ("MEDICAL", "FIRE") or (conds and "Serious Injuries" in conds):
        time_score = 88.0
    elif cat_up in ("ACCIDENT", "FLOOD"):
        time_score = 70.0
    else:
        time_score = 45.0

    # 4. Risk level / escalation potential (0-100)
    escalation_terms = ("spreading", "gas", "tanker", "transformer", "trapped", "highway", "crowd")
    esc_hits = [t for t in escalation_terms if t in text]
    if verified_critical_condition:
        risk_score = 95.0
    elif esc_hits:
        risk_score = min(100.0, 48.0 + 16.0 * len(esc_hits))
        indicators.append(f"Escalation risk: {', '.join(esc_hits[:3])}")
    else:
        risk_score = 50.0

    # 5. Incident category baseline (0-100)
    cat_scores = {"MEDICAL": 90.0, "FIRE": 88.0, "ACCIDENT": 75.0, "FLOOD": 72.0, "TRAFFIC": 45.0}
    category_score = cat_scores.get(cat_up, 55.0)
    indicators.append(f"Category baseline ({cat_up}): {int(category_score)}/100")

    # 6. Location & accessibility (0-100)
    if accessibility_score is not None:
        loc_score = max(0.0, min(100.0, float(accessibility_score)))
    else:
        loc_score = 50.0
        missing_factors.append("location_accessibility (no terrain/traffic feed; neutral baseline 50/100)")

    if ai_confidence < 0.60:
        indicators.append("Low AI confidence — operator verification advised")

    factors = {
        "people_affected": round(people_score, 1),
        "severity": round(severity_score, 1),
        "time_sensitivity": round(time_score, 1),
        "risk_level": round(risk_score, 1),
        "incident_category": round(category_score, 1),
        "location_accessibility": round(loc_score, 1),
    }

    weighted_sum = sum(factors[k] * w[k] for k in DEFAULT_URGENCY_WEIGHTS)
    normalized_score = int(round(max(0.0, min(100.0, weighted_sum))))

    # Priority categories: Critical 80-100, High 60-79, Medium 40-59, Low 0-39
    if normalized_score >= 80:
        priority: PriorityLevel = "CRITICAL"
    elif normalized_score >= 60:
        priority = "HIGH"
    elif normalized_score >= 40:
        priority = "MEDIUM"
    else:
        priority = "LOW"

    return {
        "urgency_score": normalized_score,
        "priority": priority,
        "urgency_indicators": indicators,
        "urgency_factors": factors,
        "missing_factors": missing_factors,
        "weights_used": w,
        "computed_at": datetime.now(timezone.utc).isoformat(),
    }
