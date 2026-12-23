"""ML Models, 20-Dataset Manifest, and Demand Forecasting API endpoints."""

import json
import sys
from pathlib import Path
from typing import List, Optional

import joblib
import numpy as np
from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from pydantic import BaseModel, Field

ROOT = Path(__file__).resolve().parents[3]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from ml.training.train_from_csv import train_model_from_csv  # noqa: E402
MANIFEST_PATH = ROOT / "ml" / "dataset_manifest" / "datasets_manifest.json"
REPORT_PATH = ROOT / "ml" / "evaluation" / "model_evaluation_report.json"
DEMAND_MODEL_PATH = ROOT / "ml" / "models" / "model_d_demand.joblib"

router = APIRouter(tags=["ML Operations"])


class DemandForecastRequest(BaseModel):
    zone_id: int = Field(default=0, ge=0, le=10)
    day_of_week: int = Field(default=1, ge=0, le=6)
    rain_flag: int = Field(default=0, ge=0, le=1)
    baseline_prev_hour: float = Field(default=4.0, ge=0.0, le=100.0)


@router.get("/models")
def get_model_evaluation_report():
    """Return measured evaluation metrics for all 5 trained ML models."""
    if not REPORT_PATH.exists():
        raise HTTPException(status_code=404, detail="Model evaluation report not found.")
    return json.loads(REPORT_PATH.read_text(encoding="utf-8"))


@router.get("/datasets")
def get_datasets_manifest():
    """Return the 20-dataset manifest with licensing and training status."""
    if not MANIFEST_PATH.exists():
        raise HTTPException(status_code=404, detail="Dataset manifest not found.")
    return json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))


@router.post("/forecast-demand")
def forecast_24h_demand(payload: DemandForecastRequest):
    """Run Model D to forecast hourly emergency demand (explicitly marked as prediction)."""
    if not DEMAND_MODEL_PATH.exists():
        raise HTTPException(status_code=404, detail="Demand forecasting model not trained.")
    model = joblib.load(DEMAND_MODEL_PATH)
    prev = payload.baseline_prev_hour
    forecasts = []
    for hour in range(24):
        features = np.array([[hour, payload.day_of_week, payload.zone_id, payload.rain_flag, prev]], dtype=np.float32)
        pred = max(0.0, round(float(model.predict(features)[0]), 2))
        forecasts.append({"hour": f"{hour:02d}:00", "predicted_incidents": pred, "is_prediction": True})
        prev = pred
    return {
        "zone_id": payload.zone_id,
        "disclaimer": "ML Forecast (Model D) — predicted demand only, not actual confirmed incidents.",
        "hourly_forecast": forecasts,
    }


@router.post("/train-csv")
async def train_from_uploaded_csv(
    file: UploadFile = File(...),
    target_column: Optional[str] = Form(default=None),
):
    """Train a Scikit-learn model directly from an uploaded CSV dataset."""
    if not (file.filename or "").lower().endswith(".csv"):
        raise HTTPException(status_code=400, detail="Please upload a .csv file.")
    content = await file.read()
    try:
        return train_model_from_csv(content, target_column=target_column)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
