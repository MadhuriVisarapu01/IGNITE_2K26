"""Model B – Incident Urgency Prediction (GradientBoosting vs Ridge)."""

from __future__ import annotations

import math
import sys
from pathlib import Path
from typing import Any, Dict

import joblib
import numpy as np
from sklearn.ensemble import GradientBoostingRegressor
from sklearn.linear_model import Ridge
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.model_selection import train_test_split

ROOT = Path(__file__).resolve().parents[2]
MODELS_DIR = ROOT / "ml" / "models"


def _generate_urgency_benchmark(n: int = 180, seed: int = 42):
    rng = np.random.default_rng(seed)
    # Features: severity(0-100), people_affected(0-50), time_sensitivity(0-100), risk(0-100), cat(0-100), access(0-100)
    sev = rng.uniform(25, 100, n)
    ppl = rng.integers(0, 25, n)
    time_s = rng.uniform(30, 100, n)
    risk = rng.uniform(20, 100, n)
    cat = rng.choice([45, 72, 75, 88, 90], size=n)
    acc = rng.uniform(20, 90, n)

    ppl_score = np.minimum(100.0, 30.0 + ppl * 12.0)
    noise = rng.normal(0, 2.5, n)
    target = np.clip(
        0.30 * sev + 0.20 * ppl_score + 0.20 * time_s + 0.15 * risk + 0.10 * cat + 0.05 * acc + noise,
        0,
        100,
    )
    X = np.column_stack([sev, ppl, time_s, risk, cat, acc])
    return X, target


def train_model_b() -> Dict[str, Any]:
    X, y = _generate_urgency_benchmark()
    X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42)

    candidates = {
        "GradientBoostingRegressor": GradientBoostingRegressor(random_state=42, n_estimators=120, max_depth=3),
        "RidgeRegressor": Ridge(alpha=1.0),
    }

    best_name = ""
    best_mae = float("inf")
    best_model = None
    comparison: Dict[str, Any] = {}

    for name, model in candidates.items():
        model.fit(X_train, y_train)
        pred = model.predict(X_test)
        mae = float(mean_absolute_error(y_test, pred))
        rmse = float(math.sqrt(mean_squared_error(y_test, pred)))
        r2 = float(r2_score(y_test, pred))
        comparison[name] = {
            "mae": round(mae, 3),
            "rmse": round(rmse, 3),
            "r2": round(r2, 4),
        }
        if mae < best_mae:
            best_mae = mae
            best_name = name
            best_model = model

    assert best_model is not None
    best_model.fit(X, y)
    MODELS_DIR.mkdir(parents=True, exist_ok=True)
    artifact_path = MODELS_DIR / "model_b_urgency.joblib"
    joblib.dump(best_model, artifact_path)

    return {
        "model_id": "Model B",
        "task": "Incident Urgency Prediction",
        "dataset_id": "DS-07",
        "dataset_records": len(y),
        "selected_model": best_name,
        "artifact": str(artifact_path.relative_to(ROOT)),
        "metrics": comparison[best_name],
        "model_comparison": comparison,
    }


if __name__ == "__main__":
    print(train_model_b())
