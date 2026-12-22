"""Reproducible data preprocessing utilities for RAKSHA AI 2.0 ML pipelines."""

from __future__ import annotations

from typing import List, Tuple
import re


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
