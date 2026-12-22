"""AI Classification service wrapping the trained Scikit-learn model."""

from __future__ import annotations

import sys
from pathlib import Path
from typing import Dict

# Ensure workspace root is importable so `ai_model` resolves cleanly
WORKSPACE_ROOT = Path(__file__).resolve().parents[3]
if str(WORKSPACE_ROOT) not in sys.path:
    sys.path.insert(0, str(WORKSPACE_ROOT))

from ai_model.classifier import classifier  # noqa: E402
from app.schemas import AIClassificationSchema  # noqa: E402


def initialize_ai_model() -> None:
    """Load the trained TF-IDF + Logistic Regression model into memory."""
    classifier.load()


def get_ai_status() -> Dict:
    """Return model readiness and evaluation metrics."""
    return {
        "loaded": classifier.is_loaded,
        "metrics": classifier.metrics,
    }


def classify_incident(description: str) -> AIClassificationSchema:
    """Run real ML inference on an incident description."""
    result = classifier.predict(description)
    return AIClassificationSchema(
        predicted_category=result.predicted_category,  # type: ignore[arg-type]
        confidence=result.confidence,
        probabilities=result.probabilities,
        human_review_recommended=result.human_review_recommended,
        review_reason=result.review_reason,
        model_version=result.model_version,
    )
