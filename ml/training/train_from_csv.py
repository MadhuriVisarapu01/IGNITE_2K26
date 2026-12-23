"""Train a Scikit-learn emergency/severity model directly from a CSV dataset."""

from __future__ import annotations

import argparse
import io
import json
from pathlib import Path
from typing import Any, Dict, Union

import joblib
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import RandomForestClassifier
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, classification_report, f1_score
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

ROOT = Path(__file__).resolve().parents[2]
MODELS_DIR = ROOT / "ml" / "models"


def train_model_from_csv(csv_source: Union[Path, bytes], target_column: str | None = None) -> Dict[str, Any]:
    """Load a CSV, validate non-empty rows and target label, train, evaluate, and save."""
    if isinstance(csv_source, bytes):
        df = pd.read_csv(io.BytesIO(csv_source))
    else:
        df = pd.read_csv(csv_source)

    # Drop completely empty rows (such as trailing ',,,,,,,,,' lines)
    df = df.dropna(how="all")
    if len(df) < 10:
        raise ValueError(
            f"CSV contains only {len(df)} non-empty rows. At least 10 labeled rows are required to train."
        )

    # Auto-detect target column if not provided
    candidates = ["Accident_severity", "severity", "category", "label", "target", "class"]
    target = target_column or next((c for c in candidates if c in df.columns), None)
    if target is None or target not in df.columns:
        raise ValueError(
            f"Target label column not found. Include one of {candidates} or pass target_column. "
            f"Found columns: {list(df.columns)}"
        )

    df = df.dropna(subset=[target])
    if df[target].nunique() < 2:
        raise ValueError(f"Target column '{target}' must contain at least 2 distinct classes.")

    X = df.drop(columns=[target])
    y = df[target].astype(str)

    # Detect text-only vs tabular dataset
    text_cols = [c for c in ("description", "text", "Description", "message") if c in X.columns]
    if len(X.columns) == 1 and text_cols:
        col = text_cols[0]
        X_train, X_test, y_train, y_test = train_test_split(
            X[col].fillna("").astype(str), y, test_size=0.2, random_state=42, stratify=y
        )
        pipe = Pipeline([
            ("tfidf", TfidfVectorizer(ngram_range=(1, 2), max_features=5000, stop_words="english")),
            ("clf", LogisticRegression(C=2.0, max_iter=1000, class_weight="balanced", random_state=42)),
        ])
        model_type = "TF-IDF + LogisticRegression"
    else:
        num_cols = X.select_dtypes(include=["number"]).columns.tolist()
        cat_cols = [c for c in X.columns if c not in num_cols]
        preprocessor = ColumnTransformer(
            transformers=[
                ("num", Pipeline([("imp", SimpleImputer(strategy="median")), ("sc", StandardScaler())]), num_cols),
                ("cat", Pipeline([("imp", SimpleImputer(strategy="most_frequent")), ("ohe", OneHotEncoder(handle_unknown="ignore"))]), cat_cols),
            ]
        )
        X_train, X_test, y_train, y_test = train_test_split(
            X, y, test_size=0.2, random_state=42, stratify=y
        )
        pipe = Pipeline([
            ("prep", preprocessor),
            ("clf", RandomForestClassifier(n_estimators=150, class_weight="balanced", random_state=42)),
        ])
        model_type = "ColumnTransformer + RandomForestClassifier"

    pipe.fit(X_train, y_train)
    y_pred = pipe.predict(X_test)
    acc = float(accuracy_score(y_test, y_pred))
    f1 = float(f1_score(y_test, y_pred, average="macro", zero_division=0))

    MODELS_DIR.mkdir(parents=True, exist_ok=True)
    out_path = MODELS_DIR / "custom_csv_model.joblib"
    joblib.dump(pipe, out_path)

    return {
        "status": "trained",
        "model_type": model_type,
        "target_column": target,
        "rows_used": len(df),
        "classes": sorted(y.unique().tolist()),
        "accuracy": round(acc, 4),
        "f1_macro": round(f1, 4),
        "artifact": str(out_path.relative_to(ROOT)),
        "report": classification_report(y_test, y_pred, output_dict=True, zero_division=0),
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Train a RAKSHA AI model from a CSV file.")
    parser.add_argument("csv_path", type=Path, help="Path to the CSV dataset")
    parser.add_argument("--target", type=str, default=None, help="Target label column name")
    args = parser.parse_args()
    result = train_model_from_csv(args.csv_path, target_column=args.target)
    print(json.dumps(result, indent=2))
