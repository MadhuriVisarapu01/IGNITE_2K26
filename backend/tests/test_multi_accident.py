"""Automated 6-Test-Case suite for Multi-Accident Priority & Smart Ambulance Allocation."""

import sys
from pathlib import Path

from fastapi.testclient import TestClient

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.main import app  # noqa: E402


def test_six_multi_accident_cases():
    with TestClient(app) as client:
        login = client.post(
            "/api/auth/demo-login",
            json={"email": "ops@raksha.local", "name": "Ops Commander", "role": "responder"},
        )
        assert login.status_code == 200
        headers = {"Authorization": f"Bearer {login.json()['token']}"}

        # TEST CASE 1: 4 accidents (5, 4, 3, 2 affected), 3 ambulances available
        sim = client.post("/api/simulation/multi-accident-scenario", headers=headers)
        assert sim.status_code == 200
        data = sim.json()
        opt1 = data["optimization"]
        assert len(opt1["recommended_assignments"]) == 3
        assert len(opt1["unassigned_incidents"]) == 1
        waiting_id = opt1["unassigned_incidents"][0]["incident_id"]

        # Verify the 2-person accident is the one waiting when other factors are comparable
        waiting_inc = client.get(f"/api/incidents/{waiting_id}").json()
        assert waiting_inc["people_affected"] == 2

        # TEST CASE 2: 2-person accident gets verified life-threatening condition -> jumps priority & gets ambulance
        upd_crit = client.patch(
            f"/api/incidents/{waiting_id}",
            headers=headers,
            json={"verified_critical_condition": True},
        )
        assert upd_crit.status_code == 200
        assert upd_crit.json()["priority"] == "CRITICAL"
        opt2 = client.get("/api/optimization/results").json()
        assigned_ids_2 = {a["incident_id"] for a in opt2["recommended_assignments"]}
        assert waiting_id in assigned_ids_2

        # TEST CASE 3: One ambulance becomes UNAVAILABLE -> recalculates allocation plan
        fail = client.patch("/api/resources/AMB-01", headers=headers, json={"availability": "UNAVAILABLE"})
        assert fail.status_code == 200
        opt3 = client.get("/api/optimization/results").json()
        assert len(opt3["recommended_assignments"]) == 2
        assert "AMB-01" in opt3["unavailable_resources"]

        # TEST CASE 4: Restore AMB-01 + add 4th ambulance -> all 4 accidents covered
        client.patch("/api/resources/AMB-01", headers=headers, json={"availability": "AVAILABLE"})
        res4 = client.post(
            "/api/resources",
            headers=headers,
            json={
                "name": "Ambulance 4 (Simulated)",
                "category": "AMBULANCE",
                "latitude": 12.9620,
                "longitude": 77.6130,
                "availability": "AVAILABLE",
                "capacity": 1,
                "patient_capacity": 5,
                "capabilities": ["ALS"],
            },
        )
        assert res4.status_code == 201
        opt4 = client.post("/api/optimization/run", headers=headers).json()
        assert len({a["incident_id"] for a in opt4["recommended_assignments"]}) == 4
        assert len(opt4["unassigned_incidents"]) == 0

        # TEST CASE 5: Update an accident from 2/3 people to 6 people -> urgency score increases
        target_inc_id = data["created_incidents"][2]  # 3-person accident
        before_score = client.get(f"/api/incidents/{target_inc_id}").json()["urgency_score"]
        after_upd = client.patch(
            f"/api/incidents/{target_inc_id}",
            headers=headers,
            json={"people_affected": 6},
        ).json()
        assert after_upd["people_affected"] == 6
        assert after_upd["urgency_score"] > before_score

        # TEST CASE 6: Insufficient patient capacity (patient_capacity=2 for 5-person incident)
        # Set AMB-01 patient_capacity to 2 and check capacity_warning or multi-ambulance allocation
        cap_upd = client.patch("/api/resources/AMB-01", headers=headers, json={"patient_capacity": 2})
        assert cap_upd.status_code == 200
        # Add extra spare ambulance and run on a 5-person incident
        client.post(
            "/api/resources",
            headers=headers,
            json={
                "name": "Ambulance 5 (Simulated)",
                "category": "AMBULANCE",
                "latitude": 12.9762,
                "longitude": 77.6015,
                "availability": "AVAILABLE",
                "capacity": 1,
                "patient_capacity": 2,
                "capabilities": ["ALS"],
            },
        )
        opt6 = client.post("/api/optimization/run", headers=headers).json()
        # Verify patient_capacity is evaluated in explanation_details
        assert any(
            "patient_capacity" in a.get("explanation_details", {})
            for a in opt6["recommended_assignments"]
        )
