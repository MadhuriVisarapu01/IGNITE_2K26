"""Model E – Duplicate Incident Detection (LogisticRegression vs RandomForest)."""

from __future__ import annotations

from pathlib import Path
from typing import Any, Dict

import joblib
import numpy as np
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, f1_score, precision_score, recall_score, roc_auc_score
from sklearn.model_selection import train_test_split

ROOT = Path(__file__).resolve().parents[2]
MODELS_DIR = ROOT / "ml" / "models"


def _generate_duplicate_pairs(n: int = 160, seed: int = 42):
    """Features: [haversine_km, tfidf_cosine, same_category, time_diff_min]."""
    rng = np.random.default_rng(seed)
    X_list, y_list = [], []
    for _ in range(n // 2):
        # True duplicate pair
        X_list.append([rng.uniform(0.01, 0.75), rng.uniform(0.45, 0.96), 1, rng.uniform(0.5, 25.0)])
        y_list.append(1)
        # Non-duplicate pair
        X_list.append([rng.uniform(0.8, 12.0), rng.uniform(0.0, 0.38), int(rng.random() < 0.3), rng.uniform(15.0, 240.0)])
        y_list.append(0)
    return np.array(X_list, dtype=np.float32), np.array(y_list)


def train_model_e() -> Dict[str, Any]:
    X, y = _generate_duplicate_pairs()
    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, random_state=42, stratify=y
    )

    candidates = {
        "LogisticRegression": LogisticRegression(random_state=42),
        "RandomForestClassifier": RandomForestClassifier(n_estimators=100, random_state=42),
    }

    best_name = ""
    best_f1 = -1.0
    best_model = None
    comparison: Dict[str, Any] = {}

    for name, model in candidates.items():
        model.fit(X_train, y_train)
        pred = model.predict(X_test)
        prob = model.predict_proba(X_test)[:, 1]
        acc = float(accuracy_score(y_test, pred))
        prec = float(precision_score(y_test, pred, zero_division=0))
        rec = float(recall_score(y_test, pred, zero_division=0))
        f1 = float(f1_score(y_test, pred, zero_division=0))
        auc = float(roc_auc_score(y_test, prob))
        comparison[name] = {
            "accuracy": round(acc, 4),
            "precision": round(prec, 4),
            "recall": round(rec, 4),
            "f1": round(f1, 4),
            "roc_auc": round(auc, 4),
        }
        if f1 > best_f1:
            best_f1 = f1
            best_name = name
            best_model = model

    assert best_model is not None
    best_model.fit(X, y)
    MODELS_DIR.mkdir(parents=True, exist_ok=True)
    artifact_path = MODELS_DIR / "model_e_duplicate.joblib"
    joblib.dump(best_model, artifact_path)

    return {
        "model_id": "Model E",
        "task": "Duplicate Incident Detection",
        "dataset_id": "DS-19",
        "dataset_records": len(y),
        "selected_model": best_name,
        "artifact": str(artifact_path.relative_to(ROOT)),
        "metrics": comparison[best_name],
        "model_comparison": comparison,
    }


if __name__ == "__main__":
    print(train_model_e())
