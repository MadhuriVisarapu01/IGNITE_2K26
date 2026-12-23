"""Reproducible data preprocessing utilities for RAKSHA AI 2.0 ML pipelines."""

from __future__ import annotations

import csv
import re
from pathlib import Path
from typing import Any, Dict, List, Tuple


AP_DISTRICT_COORDS: Dict[str, Tuple[float, float]] = {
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


def clean_text_records(records: List[Tuple[str, str]]) -> List[Tuple[str, str]]:
    """Remove missing, blank, and duplicate (text, label) records and normalize whitespace."""
    seen = set()
    cleaned: List[Tuple[str, str]] = []
    for text, label in records:
        if not text or not label:
            continue
        norm_text = re.sub(r"\s+", " ", str(text).strip())
        norm_label = str(label).strip().lower()
        if len(norm_text) < 5:
            continue
        key = (norm_text.lower(), norm_label)
        if key in seen:
            continue
        seen.add(key)
        cleaned.append((norm_text, norm_label))
    return cleaned


def parse_ap_multi_section_csv(csv_path: Path) -> Dict[str, List[Dict[str, Any]]]:
    """Parse the multi-section AP emergency CSV (Fire, Road Accidents, Disasters), dropping blank rows."""
    sections: Dict[str, List[Dict[str, Any]]] = {"fire": [], "accident": [], "disaster": []}
    if not csv_path.exists():
        return sections

    lines = csv_path.read_text(encoding="utf-8-sig", errors="replace").splitlines()
    current_headers: List[str] = []
    current_section: str = ""

    for line in lines:
        stripped = line.strip()
        if not stripped or stripped.replace(",", "") == "":
            continue
        row = next(csv.reader([line]))
        first = row[0].strip()
        if first == "Incident_ID":
            current_headers = row
            current_section = "fire"
            continue
        if first == "Time":
            current_headers = row
            current_section = ""  # Empty driver-table section
            continue
        if first == "Accident_ID":
            current_headers = row
            current_section = "accident"
            continue
        if first == "Disaster_ID":
            current_headers = row
            current_section = "disaster"
            continue
        if current_section and len(row) == len(current_headers):
            sections[current_section].append(dict(zip(current_headers, row)))

    return sections
