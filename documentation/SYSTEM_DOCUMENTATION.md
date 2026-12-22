# RAKSHA AI 2.0 – Architecture, Scoring & Optimization Documentation

## 1. System Architecture

```mermaid
flowchart LR
  Citizen["Citizen Portal / Voice / Offline IndexedDB"] -->|"REST + Auth Token"| API["FastAPI Backend"]
  Operator["Command Centre UI (React + Leaflet + Recharts)"] <-->|"REST + SSE / Firestore onSnapshot"| API
  API --> ML["ML Pipeline (5 Models + Visual AI)"]
  API --> Urgency["Weighted Urgency Engine (0-100)"]
  API --> OR["Google OR-Tools CBC MIP Solver"]
  API --> FB["Firebase Firestore / Storage / Auth"]
```

## 2. Weighted Urgency Scoring Formula

$$\text{Urgency Score} = \sum_{i=1}^{6} (\text{Factor Score}_i \times \text{Factor Weight}_i)$$

- **Default Initial Weights (sum = 100%):**
  - Severity: `30%`
  - People Affected: `20%`
  - Time Sensitivity: `20%`
  - Risk Level: `15%`
  - Incident Category: `10%`
  - Location Accessibility: `5%`
- **Priority Tiers:** `CRITICAL` ($\ge 78$), `HIGH` ($60\text{–}77$), `MEDIUM` ($42\text{–}59$), `LOW` ($< 42$).
- **Missing Factor Integrity:** Unavailable factors (such as unreported `people_affected` or missing traffic feed for `location_accessibility`) are explicitly listed in `missing_factors` rather than invented.

## 3. Google OR-Tools Resource Optimization

- **Solver:** `pywraplp.Solver.CreateSolver("CBC")` Mixed-Integer Linear Program.
- **Hard Constraints:**
  1. Each active incident is assigned to at most one resource ($\sum_r x_{i,r} + u_i = 1$).
  2. Resource capacity cannot be exceeded ($\sum_i x_{i,r} \le \text{capacity}_r$).
  3. Only `AVAILABLE` resources with compatible category capabilities are eligible.
  4. Approved real-world dispatches are preserved.
- **Human-in-the-Loop States:** `RECOMMENDED`, `PENDING_APPROVAL`, `APPROVED`, `REJECTED`, `DISPATCHED`, `COMPLETED`, `CANCELLED`.

## 4. 20-Dataset Manifest & 5 Trained Models

- Manifest: `ml/dataset_manifest/datasets_manifest.json` (20 datasets documented with actual sources, licenses, schemas, and honest availability status).
- Trained Models (`ml/evaluation/evaluate_all.py` → `ml/evaluation/model_evaluation_report.json`):
  - **Model A:** Emergency Text Classification (`TF-IDF + LogisticRegression` vs `CalibratedLinearSVC`)
  - **Model B:** Incident Urgency Prediction (`GradientBoostingRegressor` vs `RidgeRegressor`)
  - **Model C:** Emergency Image Feature Classification (`RandomForestClassifier` vs `MLPClassifier`)
  - **Model D:** Emergency Demand Forecasting (`RandomForestRegressor` vs `RidgeRegressor`, chronological validation)
  - **Model E:** Duplicate Incident Detection (`LogisticRegression` vs `RandomForestClassifier`)
