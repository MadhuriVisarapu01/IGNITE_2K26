"""Automated 5-scenario validation suite for RAKSHA AI 2.0 IGNITE 2026 requirements."""

import io
import json
import sys
from pathlib import Path

from fastapi.testclient import TestClient

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.main import app  # noqa: E402


def test_five_demonstration_scenarios():
    with TestClient(app) as client:
        resp_login = client.post(
            "/api/auth/demo-login",
            json={"email": "ops@raksha.local", "name": "Ops Commander", "role": "responder"},
        )
        assert resp_login.status_code == 200
        headers = {"Authorization": f"Bearer {resp_login.json()['token']}"}
        client.post("/api/simulation/reset", headers=headers)

        # Scenario 1: Multiple incidents (CSV bulk import) with multiple available resources
        csv_content = (
            "title,description,latitude,longitude,people_affected\n"
            "Highway Pileup,Three cars collided on bypass with debris,12.975,77.605,4\n"
            "Invalid Row,short,999,77.6,1\n"
        )
        imp = client.post(
            "/api/incidents/import",
            headers=headers,
            files={"file": ("batch.csv", csv_content.encode("utf-8"), "text/csv")},
        )
        assert imp.status_code == 200
        assert imp.json()["imported_count"] == 1
        assert imp.json()["skipped_invalid_count"] == 1

        opt1 = client.post("/api/optimization/run", headers=headers)
        assert opt1.status_code == 200
        opt1_data = opt1.json()
        assert len(opt1_data["recommended_assignments"]) >= 1
        # Explainability check
        assert "why_selected" in opt1_data["recommended_assignments"][0]["explanation_details"]

        # Scenario 2: Critical incident added -> dynamic re-optimization
        crit = client.post(
            "/api/incidents",
            headers=headers,
            json={
                "title": "Critical Gas Explosion & Collapse",
                "description": "Major LPG explosion and collapsed wall with people trapped and bleeding",
                "latitude": 12.977,
                "longitude": 77.599,
                "people_affected": 8,
            },
        )
        assert crit.status_code == 201
        assert crit.json()["priority"] == "CRITICAL"

        # Scenario 3: Ambulance becomes unavailable -> dynamic re-optimization
        fail_res = client.patch(
            "/api/resources/RES-AMB01",
            headers=headers,
            json={"availability": "UNAVAILABLE"},
        )
        assert fail_res.status_code == 200
        opt_after_fail = client.get("/api/optimization/results").json()
        assert "RES-AMB01" in opt_after_fail["unavailable_resources"]

        # Scenario 4: Operator changes urgency scoring weights & rankings recalculate
        bad_w = client.put(
            "/api/urgency/weights",
            headers=headers,
            json={"weights": {"severity": 0.9, "people_affected": 0.2, "time_sensitivity": 0.2, "risk_level": 0.15, "incident_category": 0.1, "location_accessibility": 0.05}},
        )
        assert bad_w.status_code == 422

        good_w = client.put(
            "/api/urgency/weights",
            headers=headers,
            json={"weights": {"severity": 0.40, "people_affected": 0.25, "time_sensitivity": 0.15, "risk_level": 0.10, "incident_category": 0.05, "location_accessibility": 0.05}},
        )
        assert good_w.status_code == 200
        assert len(good_w.json()["after_rankings"]) >= 1

        # Scenario 5: Two similar emergency reports detected as possible duplicates
        d1 = client.post(
            "/api/incidents",
            headers=headers,
            json={
                "title": "Substation Smoke Alert",
                "description": "Thick black smoke coming from electrical substation near market gate",
                "latitude": 12.9710,
                "longitude": 77.5950,
            },
        )
        d2 = client.post(
            "/api/incidents",
            headers=headers,
            json={
                "title": "Market Gate Substation Fire Smoke",
                "description": "Thick black smoke coming from electrical substation near market gate",
                "latitude": 12.9711,
                "longitude": 77.5951,
            },
        )
        assert d2.json()["potential_duplicate_of"] == d1.json()["incident_id"]

        # Verify ML models, 20-dataset manifest, and demand forecast endpoints
        assert len(client.get("/api/ml/datasets").json()) == 20
        assert len(client.get("/api/ml/models").json()["models"]) == 5
        fc = client.post("/api/ml/forecast-demand", json={"zone_id": 0, "day_of_week": 1, "rain_flag": 1, "baseline_prev_hour": 5.0})
        assert fc.status_code == 200
        assert len(fc.json()["hourly_forecast"]) == 24
