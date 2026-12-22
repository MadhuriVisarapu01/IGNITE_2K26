"""Inference wrapper for the trained RAKSHA AI emergency classifier."""

from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path
from typing import Dict, Optional

import joblib

ARTIFACTS_DIR = Path(__file__).resolve().parent / "artifacts"
MODEL_PATH = ARTIFACTS_DIR / "emergency_classifier.joblib"
METRICS_PATH = ARTIFACTS_DIR / "model_metrics.json"

CONFIDENCE_THRESHOLD = 0.60
MARGIN_THRESHOLD = 0.15


@dataclass(frozen=True)
class ClassificationResult:
    predicted_category: str
    confidence: float
    probabilities: Dict[str, float]
    human_review_recommended: bool
    review_reason: Optional[str]
    model_version: str


class EmergencyClassifier:
    """Loads the trained Scikit-learn pipeline and performs incident classification."""

    def __init__(self, model_path: Path = MODEL_PATH) -> None:
        self._model_path = model_path
        self._pipeline = None
        self._metrics: Optional[Dict] = None

    def load(self) -> None:
        if not self._model_path.exists():
            raise FileNotFoundError(
                f"Trained model artifact not found at {self._model_path}. "
                "Run `python -m ai_model.train` first."
            )
        self._pipeline = joblib.load(self._model_path)
        if METRICS_PATH.exists():
            self._metrics = json.loads(METRICS_PATH.read_text(encoding="utf-8"))

    @property
    def is_loaded(self) -> bool:
        return self._pipeline is not None

    @property
    def metrics(self) -> Dict:
        if self._metrics is None and METRICS_PATH.exists():
            self._metrics = json.loads(METRICS_PATH.read_text(encoding="utf-8"))
        return self._metrics or {}

    def predict(self, description: str) -> ClassificationResult:
        if not description or not description.strip():
            raise ValueError("Incident description must be non-empty.")

        if self._pipeline is None:
            self.load()

        clean_text = description.strip()
        proba = self._pipeline.predict_proba([clean_text])[0]
        classes = list(self._pipeline.classes_)

        prob_map = {
            str(cls): round(float(score), 4)
            for cls, score in sorted(zip(classes, proba), key=lambda x: x[1], reverse=True)
        }

        sorted_scores = sorted(proba, reverse=True)
        top_prob = float(sorted_scores[0])
        second_prob = float(sorted_scores[1]) if len(sorted_scores) > 1 else 0.0
        margin = top_prob - second_prob

        predicted_category = str(classes[int(proba.argmax())])

        human_review_recommended = False
        review_reason = None
        if top_prob < CONFIDENCE_THRESHOLD:
            human_review_recommended = True
            review_reason = (
                f"Model confidence ({top_prob:.0%}) is below the {CONFIDENCE_THRESHOLD:.0%} "
                "auto-triage threshold."
            )
        elif margin < MARGIN_THRESHOLD:
            human_review_recommended = True
            review_reason = (
                f"Close probability margin ({margin:.0%}) between top categories; "
                "dispatcher verification recommended."
            )

        trained_at = self.metrics.get("trained_at", "v1")
        return ClassificationResult(
            predicted_category=predicted_category,
            confidence=round(top_prob, 4),
            probabilities=prob_map,
            human_review_recommended=human_review_recommended,
            review_reason=review_reason,
            model_version=f"tfidf-logreg-{trained_at[:10]}",
        )


classifier = EmergencyClassifier()
