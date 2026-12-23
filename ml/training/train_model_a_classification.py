"""Model A – Emergency Classification (TF-IDF + LogisticRegression vs LinearSVC)."""

from __future__ import annotations

import sys
from pathlib import Path
from typing import Any, Dict

import joblib
from sklearn.calibration import CalibratedClassifierCV
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    accuracy_score,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
    roc_auc_score,
)
from sklearn.model_selection import StratifiedKFold, cross_val_score, train_test_split
from sklearn.pipeline import Pipeline
from sklearn.svm import LinearSVC

ROOT = Path(__file__).resolve().parents[2]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from ai_model.dataset import TRAINING_DATA  # noqa: E402
from ml.preprocessing.preprocess import clean_text_records, parse_ap_multi_section_csv  # noqa: E402

MODELS_DIR = ROOT / "ml" / "models"
AP_DATASET_PATH = ROOT / "ml" / "datasets" / "ap_emergency_records.csv"


def _load_ap_classification_records() -> list[tuple[str, str]]:
    """Build labelled text records from the AP multi-section emergency CSV."""
    sections = parse_ap_multi_section_csv(AP_DATASET_PATH)
    records: list[tuple[str, str]] = []
    for r in sections.get("fire", []):
        text = (
            f"Fire incident at {r.get('Location_Type', 'premises')} in "
            f"{r.get('City_Town', '')}, {r.get('District', '')} caused by "
            f"{r.get('Probable_Cause', 'unknown cause')}, severity {r.get('Severity', '')}."
        )
        records.append((text, "fire"))
    for r in sections.get("accident", []):
        text = (
            f"{r.get('Accident_Type', 'Road accident')} on {r.get('Road_Type', 'road')} in "
            f"{r.get('City_Town', '')}, {r.get('District', '')} involving "
            f"{r.get('Primary_Vehicle_Type', 'vehicle')} due to {r.get('Probable_Cause', 'unknown')}."
        )
        records.append((text, "accident"))
    for r in sections.get("disaster", []):
        dtype = r.get("Disaster_Type", "Disaster")
        dlow = dtype.lower()
        if "fire" in dlow:
            label = "fire"
        elif "accident" in dlow:
            label = "accident"
        elif any(k in dlow for k in ("flood", "cyclone", "rainfall", "landslide")):
            label = "flood"
        else:
            label = "other"
        text = (
            f"{dtype} reported in {r.get('City_Town', '')}, {r.get('District', '')} "
            f"affecting {r.get('Infrastructure_Affected', 'area')} under {r.get('Weather_Conditions', '')} weather."
        )
        records.append((text, label))
    return records


def train_model_a() -> Dict[str, Any]:
    combined = list(TRAINING_DATA) + _load_ap_classification_records()
    cleaned = clean_text_records(combined)
    texts = [t for t, _ in cleaned]
    labels = [l for _, l in cleaned]

    X_train, X_test, y_train, y_test = train_test_split(
        texts, labels, test_size=0.2, random_state=42, stratify=labels
    )

    candidates = {
        "TF-IDF + LogisticRegression": Pipeline([
            ("tfidf", TfidfVectorizer(ngram_range=(1, 2), max_features=5000, stop_words="english", sublinear_tf=True)),
            ("clf", LogisticRegression(C=2.0, max_iter=1000, class_weight="balanced", random_state=42)),
        ]),
        "TF-IDF + CalibratedLinearSVC": Pipeline([
            ("tfidf", TfidfVectorizer(ngram_range=(1, 2), max_features=5000, stop_words="english", sublinear_tf=True)),
            ("clf", CalibratedClassifierCV(LinearSVC(C=1.0, class_weight="balanced", random_state=42), cv=3)),
        ]),
    }

    best_name = ""
    best_acc = -1.0
    best_pipe = None
    comparison: Dict[str, Any] = {}
    cv = StratifiedKFold(n_splits=5, shuffle=True, random_state=42)

    for name, pipe in candidates.items():
        pipe.fit(X_train, y_train)
        y_pred = pipe.predict(X_test)
        y_prob = pipe.predict_proba(X_test)
        acc = float(accuracy_score(y_test, y_pred))
        f1 = float(f1_score(y_test, y_pred, average="macro", zero_division=0))
        prec = float(precision_score(y_test, y_pred, average="macro", zero_division=0))
        rec = float(recall_score(y_test, y_pred, average="macro", zero_division=0))
        auc = float(roc_auc_score(y_test, y_prob, multi_class="ovr"))
        cv_mean = float(cross_val_score(pipe, texts, labels, cv=cv, scoring="accuracy").mean())
        cm = confusion_matrix(y_test, y_pred).tolist()

        comparison[name] = {
            "accuracy": round(acc, 4),
            "precision_macro": round(prec, 4),
            "recall_macro": round(rec, 4),
            "f1_macro": round(f1, 4),
            "roc_auc_ovr": round(auc, 4),
            "cv_5fold_accuracy": round(cv_mean, 4),
            "confusion_matrix": cm,
        }
        if acc > best_acc:
            best_acc = acc
            best_name = name
            best_pipe = pipe

    assert best_pipe is not None
    best_pipe.fit(texts, labels)
    MODELS_DIR.mkdir(parents=True, exist_ok=True)
    artifact_path = MODELS_DIR / "model_a_classifier.joblib"
    joblib.dump(best_pipe, artifact_path)

    return {
        "model_id": "Model A",
        "task": "Emergency Text Classification",
        "dataset_id": "DS-01",
        "dataset_records": len(cleaned),
        "selected_model": best_name,
        "artifact": str(artifact_path.relative_to(ROOT)),
        "metrics": comparison[best_name],
        "model_comparison": comparison,
    }


if __name__ == "__main__":
    print(train_model_a())
