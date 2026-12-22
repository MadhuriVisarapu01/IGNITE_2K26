"""Multi-Incident Intelligence: Urgency scoring, duplicate detection, and spatial clustering."""

from __future__ import annotations

import math
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple

import networkx as nx
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

from app.schemas import PriorityLevel
from app.services.urgency_engine import compute_weighted_urgency

CRITICAL_KEYWORDS = {
    "trapped",
    "explosion",
    "unconscious",
    "not breathing",
    "cardiac",
    "heart attack",
    "stroke",
    "arterial",
    "engulfed",
    "submerged",
    "collapsed",
    "gas leak",
    "bleeding",
    "seizure",
}

HIGH_KEYWORDS = {
    "fire",
    "flames",
    "smoke",
    "collision",
    "overturned",
    "injured",
    "fracture",
    "chest pain",
    "flood",
    "blocked",
    "ambulance",
    "crash",
}


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Great-circle distance between two GPS coordinates in kilometers."""
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlambda = math.radians(lon2 - lon1)
    a = math.sin(dphi / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dlambda / 2) ** 2
    return 2 * r * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def assess_urgency(
    description: str,
    category: str,
    ai_confidence: float,
    visual_indicators: Optional[List[str]] = None,
    weights: Optional[Dict[str, float]] = None,
    people_affected: Optional[int] = None,
) -> Tuple[PriorityLevel, int, List[str]]:
    """Compute explainable urgency score (0-100) and priority tier via weighted engine."""
    res = compute_weighted_urgency(
        description=description,
        category=category,
        ai_confidence=ai_confidence,
        weights=weights,
        people_affected=people_affected,
        visual_indicators=visual_indicators,
    )
    return res["priority"], res["urgency_score"], res["urgency_indicators"]


def detect_potential_duplicate(
    title: str,
    description: str,
    latitude: float,
    longitude: float,
    existing_incidents: List[Dict[str, Any]],
) -> Tuple[Optional[str], Optional[float]]:
    """Detect if a new report closely matches an active incident within 1 km."""
    active = [
        inc
        for inc in existing_incidents
        if str(inc.get("status", "")).upper() not in ("RESOLVED", "CLOSED")
    ]
    if not active:
        return None, None

    new_text = f"{title} {description}".strip()
    candidates = []
    for inc in active:
        dist = haversine_km(latitude, longitude, float(inc["latitude"]), float(inc["longitude"]))
        if dist <= 5.0:
            candidates.append((inc, dist))

    if not candidates:
        return None, None

    corpus = [new_text] + [f"{c[0].get('title', '')} {c[0].get('description', '')}" for c in candidates]
    try:
        vec = TfidfVectorizer(stop_words="english").fit_transform(corpus)
        sims = cosine_similarity(vec[0:1], vec[1:]).flatten()
    except ValueError:
        return None, None

    best_idx = int(sims.argmax())
    best_sim = float(sims[best_idx])
    best_dist = candidates[best_idx][1]
    if (best_dist <= 1.5 and best_sim >= 0.42) or best_sim >= 0.78:
        matched_inc = candidates[best_idx][0]
        return str(matched_inc.get("incident_id") or matched_inc.get("id")), round(best_sim, 4)
    return None, None


def compute_spatial_clusters(incidents: List[Dict[str, Any]], radius_km: float = 0.6) -> Dict[str, str]:
    """Use NetworkX connected components to group nearby incidents into geographic clusters."""
    graph = nx.Graph()
    for inc in incidents:
        inc_id = str(inc.get("incident_id") or inc.get("id"))
        graph.add_node(inc_id)

    for i in range(len(incidents)):
        for j in range(i + 1, len(incidents)):
            a, b = incidents[i], incidents[j]
            dist = haversine_km(
                float(a["latitude"]),
                float(a["longitude"]),
                float(b["latitude"]),
                float(b["longitude"]),
            )
            if dist <= radius_km:
                id_a = str(a.get("incident_id") or a.get("id"))
                id_b = str(b.get("incident_id") or b.get("id"))
                graph.add_edge(id_a, id_b, distance_km=round(dist, 3))

    cluster_map: Dict[str, str] = {}
    for idx, component in enumerate(nx.connected_components(graph), start=1):
        cluster_label = f"CLU-{idx:02d}"
        for node_id in component:
            cluster_map[node_id] = cluster_label
    return cluster_map
