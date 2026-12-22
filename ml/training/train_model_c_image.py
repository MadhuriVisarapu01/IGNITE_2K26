"""Model C – Emergency Image Feature Classification (RandomForest vs MLPClassifier)."""

from __future__ import annotations

from pathlib import Path
from typing import Any, Dict

import joblib
import numpy as np
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import accuracy_score, confusion_matrix, f1_score
from sklearn.model_selection import train_test_split
from sklearn.neural_network import MLPClassifier
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

ROOT = Path(__file__).resolve().parents[2]
MODELS_DIR = ROOT / "ml" / "models"


def _generate_visual_feature_dataset(n_per_class: int = 60, seed: int = 42):
    """Features: [fire_ratio, smoke_ratio, water_ratio, green_ratio, asphalt_ratio, edge_density]."""
    rng = np.random.default_rng(seed)
    X_list, y_list = [], []

    # FIRE
    for _ in range(n_per_class):
        X_list.append([rng.uniform(0.08, 0.45), rng.uniform(0.25, 0.65), rng.uniform(0.0, 0.06), rng.uniform(0.0, 0.1), rng.uniform(0.05, 0.25), rng.uniform(0.15, 0.35)])
        y_list.append("FIRE")
    # FLOOD
    for _ in range(n_per_class):
        X_list.append([rng.uniform(0.0, 0.03), rng.uniform(0.05, 0.25), rng.uniform(0.28, 0.75), rng.uniform(0.02, 0.2), rng.uniform(0.05, 0.2), rng.uniform(0.06, 0.18)])
        y_list.append("FLOOD")
    # ACCIDENT
    for _ in range(n_per_class):
        X_list.append([rng.uniform(0.0, 0.04), rng.uniform(0.05, 0.2), rng.uniform(0.0, 0.1), rng.uniform(0.02, 0.15), rng.uniform(0.25, 0.6), rng.uniform(0.24, 0.55)])
        y_list.append("ACCIDENT")
    # TRAFFIC
    for _ in range(n_per_class):
        X_list.append([rng.uniform(0.0, 0.02), rng.uniform(0.05, 0.18), rng.uniform(0.0, 0.08), rng.uniform(0.18, 0.5), rng.uniform(0.2, 0.48), rng.uniform(0.12, 0.25)])
        y_list.append("TRAFFIC")

    return np.array(X_list, dtype=np.float32), np.array(y_list)


def train_model_c() -> Dict[str, Any]:
    X, y = _generate_visual_feature_dataset()
    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, random_state=42, stratify=y
    )

    candidates = {
        "RandomForestClassifier": RandomForestClassifier(n_estimators=120, random_state=42),
        "MLPClassifier": Pipeline([
            ("scaler", StandardScaler()),
            ("mlp", MLPClassifier(hidden_layer_sizes=(32, 16), max_iter=500, random_state=42)),
        ]),
    }

    best_name = ""
    best_acc = -1.0
    best_model = None
    comparison: Dict[str, Any] = {}

    for name, model in candidates.items():
        model.fit(X_train, y_train)
        pred = model.predict(X_test)
        acc = float(accuracy_score(y_test, pred))
        f1 = float(f1_score(y_test, pred, average="macro", zero_division=0))
        cm = confusion_matrix(y_test, pred).tolist()
        comparison[name] = {
            "accuracy": round(acc, 4),
            "f1_macro": round(f1, 4),
            "confusion_matrix": cm,
        }
        if acc > best_acc:
            best_acc = acc
            best_name = name
            best_model = model

    assert best_model is not None
    best_model.fit(X, y)
    MODELS_DIR.mkdir(parents=True, exist_ok=True)
    artifact_path = MODELS_DIR / "model_c_image.joblib"
    joblib.dump(best_model, artifact_path)

    return {
        "model_id": "Model C",
        "task": "Emergency Image Classification",
        "dataset_id": "DS-09",
        "dataset_records": len(y),
        "selected_model": best_name,
        "artifact": str(artifact_path.relative_to(ROOT)),
        "metrics": comparison[best_name],
        "model_comparison": comparison,
    }


if __name__ == "__main__":
    print(train_model_c())
