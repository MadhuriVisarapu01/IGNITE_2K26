"""Master evaluation runner for all 5 RAKSHA AI 2.0 ML models."""

from __future__ import annotations

import json
import sys
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from ml.training.train_model_a_classification import train_model_a
from ml.training.train_model_b_urgency import train_model_b
from ml.training.train_model_c_image import train_model_c
from ml.training.train_model_d_demand import train_model_d
from ml.training.train_model_e_duplicate import train_model_e

REPORT_PATH = ROOT / "ml" / "evaluation" / "model_evaluation_report.json"


def evaluate_all():
    results = [
        train_model_a(),
        train_model_b(),
        train_model_c(),
        train_model_d(),
        train_model_e(),
    ]
    report = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "random_seed": 42,
        "models": results,
    }
    REPORT_PATH.parent.mkdir(parents=True, exist_ok=True)
    REPORT_PATH.write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(f"Saved evaluation report to {REPORT_PATH}")
    return report


if __name__ == "__main__":
    evaluate_all()
