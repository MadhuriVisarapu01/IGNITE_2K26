"""Multilingual Voice Emergency Reporting NLP Interpreter (Telugu, Hindi, English)."""

import re
from typing import Dict, List, Optional
from fastapi import APIRouter
from pydantic import BaseModel, Field

from app.services.ai_service import classify_incident

router = APIRouter(tags=["Voice Reporting"])

# Multilingual emergency keyword normalization (Telugu transliterated/script, Hindi, English)
MULTILINGUAL_MAP: Dict[str, str] = {
    # Telugu (transliterated + script)
    "road accident": "vehicle collision crash accident",
    "accident jarigindi": "vehicle collision crash occurred",
    "accident": "vehicle collision crash",
    "jarigindi": "occurred",
    "manta": "fire",
    "mantalu": "fire flames",
    "agni": "fire",
    "varada": "flood",
    "neeru": "water flooding",
    "vaidya": "medical emergency",
    "hospital": "medical emergency",
    "pramadham": "accident",
    "traffic jam": "traffic blockage",
    "రహదారి ప్రమాదం": "road accident",
    "ప్రమాదం": "accident",
    "మంటలు": "fire flames",
    "అగ్ని": "fire",
    "వరద": "flood",
    "వైద్య": "medical emergency",
    # Hindi (transliterated + Devanagari)
    "aag lagi": "fire broke out",
    "aag": "fire",
    "durghatna": "road accident",
    "hadse": "accident",
    "baadh": "flood",
    "behosh": "person unconscious medical",
    "dil ka daura": "cardiac medical emergency",
    "आग": "fire",
    "दुर्घटना": "road accident",
    "बाढ़": "flood",
    "बेहोश": "person unconscious medical",
    "ट्रैफिक": "traffic blockage",
}


class VoiceInterpretRequest(BaseModel):
    transcript: str = Field(..., min_length=3, max_length=2000)
    language: str = Field(default="en-IN", max_length=20)


class VoiceInterpretResponse(BaseModel):
    original_transcript: str
    language: str
    generated_title: str
    generated_description: str
    predicted_category: str
    confidence: float
    extracted_location: Optional[str] = None
    extracted_entities: List[str] = Field(default_factory=list)


def _extract_location(text: str) -> Optional[str]:
    # Match patterns like "Vizianagaram lo ...", "in Hyderabad", "near MG Road", "at Station"
    m = re.search(r"\b([A-Z][a-zA-Z]{2,}(?:\s+[A-Z][a-zA-Z]+)?)\s+(?:lo|mein|me)\b", text)
    if m:
        return m.group(1)
    m2 = re.search(r"\b(?:in|at|near)\s+([A-Z][a-zA-Z0-9\s]{2,30}?)(?:[,.]|$|\s+(?:and|with|where))", text)
    if m2:
        return m2.group(1).strip()
    return None


@router.post("/interpret", response_model=VoiceInterpretResponse)
def interpret_voice_report(payload: VoiceInterpretRequest):
    """Normalize multilingual voice transcript, extract entities, and classify category."""
    raw = payload.transcript.strip()
    normalized = raw.lower()

    extracted_entities: List[str] = []
    for src, target in MULTILINGUAL_MAP.items():
        if src in normalized:
            normalized = normalized.replace(src, target)
            extracted_entities.append(target)

    location = _extract_location(raw)
    ai = classify_incident(normalized if len(normalized) >= 10 else f"Emergency reported: {normalized}")
    cat_label = ai.predicted_category.capitalize()

    if location:
        generated_desc = f"A {ai.predicted_category} emergency has been reported in {location}. Details: {raw}"
        generated_title = f"{cat_label} reported in {location}"
    else:
        generated_desc = f"A {ai.predicted_category} emergency has been reported via voice: {raw}"
        generated_title = f"Voice-reported {cat_label} emergency"

    return VoiceInterpretResponse(
        original_transcript=raw,
        language=payload.language,
        generated_title=generated_title[:120],
        generated_description=generated_desc[:2000],
        predicted_category=ai.predicted_category,
        confidence=ai.confidence,
        extracted_location=location,
        extracted_entities=list(dict.fromkeys(extracted_entities)),
    )
