"""Model D – Emergency Demand Forecasting (Chronological split: RandomForest vs Ridge)."""

from __future__ import annotations

import math
from pathlib import Path
from typing import Any, Dict

import joblib
import numpy as np
from sklearn.ensemble import RandomForestRegressor
from sklearn.linear_model import Ridge
from sklearn.metrics import mean_absolute_error, mean_squared_error

ROOT = Path(__file__).resolve().parents[2]
MODELS_DIR = ROOT / "ml" / "models"


def _generate_hourly_demand(hours: int = 720, seed: int = 42):
    rng = np.random.default_rng(seed)
    rows, targets = [], []
    prev = 3.0
    for t in range(hours):
        hour = t % 24
        dow = (t // 24) % 7
        zone = t % 4
        rain = 1 if rng.random() < 0.18 else 0
        rush = 1.8 if hour in (8, 9, 17, 18, 19, 20) else 0.7
        demand = max(0.0, 2.0 + rush * 2.2 + rain * 2.5 + (0.4 if dow in (4, 5) else 0.0) + 0.3 * prev + rng.normal(0, 0.7))
        rows.append([hour, dow, zone, rain, round(prev, 2)])
        targets.append(round(demand, 2))
        prev = demand
    return np.array(rows, dtype=np.float32), np.array(targets, dtype=np.float32)


def train_model_d() -> Dict[str, Any]:
    X, y = _generate_hourly_demand()
    # Chronological validation split (no shuffling / no future leakage)
    split_idx = int(len(X) * 0.8)
    X_train, X_test = X[:split_idx], X[split_idx:]
    y_train, y_test = y[:split_idx], y[split_idx:]

    candidates = {
        "RandomForestRegressor": RandomForestRegressor(n_estimators=100, random_state=42),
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
        comparison[name] = {"mae": round(mae, 3), "rmse": round(rmse, 3)}
        if mae < best_mae:
            best_mae = mae
            best_name = name
            best_model = model

    assert best_model is not None
    best_model.fit(X, y)
    MODELS_DIR.mkdir(parents=True, exist_ok=True)
    artifact_path = MODELS_DIR / "model_d_demand.joblib"
    joblib.dump(best_model, artifact_path)

    return {
        "model_id": "Model D",
        "task": "Emergency Demand Forecasting (Chronological Validation)",
        "dataset_id": "DS-15",
        "dataset_records": len(y),
        "selected_model": best_name,
        "artifact": str(artifact_path.relative_to(ROOT)),
        "metrics": comparison[best_name],
        "model_comparison": comparison,
    }


if __name__ == "__main__":
    print(train_model_d())
