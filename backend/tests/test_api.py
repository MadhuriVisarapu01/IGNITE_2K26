"""End-to-end API, Visual AI, OR-Tools optimization, and RBAC tests for RAKSHA AI 2.0."""

import io
import sys
from pathlib import Path

from fastapi.testclient import TestClient
from PIL import Image

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.main import app  # noqa: E402


def _make_sample_png(rgb=(230, 80, 20)) -> bytes:
    img = Image.new("RGB", (64, 64), color=rgb)
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


def test_raksha_2_full_workflow():
    with TestClient(app) as client:
        # 1. Health check
        health = client.get("/api/health")
        assert health.status_code == 200
        assert health.json()["ai_model_loaded"] is True

        # 2. Visual AI image analysis
        img_bytes = _make_sample_png((235, 90, 25))
        vis = client.post(
            "/api/image-analysis/analyze",
            files={"file": ("fire_scene.png", img_bytes, "image/png")},
        )
        assert vis.status_code == 200
        v_data = vis.json()
        assert v_data["human_verification_required"] is True
        assert v_data["suggested_category"] in ("FIRE", "ACCIDENT", "TRAFFIC", "FLOOD", "MEDICAL")

        # 3. Citizen demo login & photo-assisted incident submission
        cit_login = client.post(
            "/api/auth/demo-login",
            json={"email": "citizen@raksha.local", "name": "Test Citizen", "role": "citizen"},
        )
        assert cit_login.status_code == 200
        cit_headers = {"Authorization": f"Bearer {cit_login.json()['token']}"}

        created = client.post(
            "/api/incidents",
            headers=cit_headers,
            json={
                "title": "Highway medical emergency",
                "description": "Elderly passenger collapsed with severe chest pain and not breathing",
                "latitude": 12.9716,
                "longitude": 77.5946,
                "location_address": "MG Road, Bengaluru",
            },
        )
        assert created.status_code == 201
        inc = created.json()
        assert inc["priority"] in ("CRITICAL", "HIGH")
        assert inc["status"] == "REPORTED"
        inc_id = inc["incident_id"]

        # 4. RBAC: Citizen MUST NOT run optimization or approve assignments
        assert client.post("/api/optimization/run", headers=cit_headers).status_code == 403

        # 5. Responder/Admin login -> run OR-Tools optimization & approve
        resp_login = client.post(
            "/api/auth/demo-login",
            json={"email": "responder@raksha.local", "name": "Commander Unit", "role": "responder"},
        )
        resp_headers = {"Authorization": f"Bearer {resp_login.json()['token']}"}

        opt = client.post("/api/optimization/run", headers=resp_headers)
        assert opt.status_code == 200
        opt_data = opt.json()
        assert len(opt_data["recommended_assignments"]) >= 1
        first_asg = opt_data["recommended_assignments"][0]
        assert first_asg["approval_status"] == "PENDING_APPROVAL"

        approved = client.post(
            f"/api/optimization/approve/{first_asg['assignment_id']}",
            headers=resp_headers,
        )
        assert approved.status_code == 200
        assert approved.json()["approval_status"] == "APPROVED"

        # 6. Simulate resource failure -> dynamic re-optimization
        fail_res = client.post("/api/simulation/resource-failure", headers=resp_headers)
        assert fail_res.status_code == 200

        # 7. Resolve incident
        resolved = client.patch(
            f"/api/incidents/{inc_id}/status",
            headers=resp_headers,
            json={"status": "RESOLVED", "responder_notes": "Simulated unit assisted patient."},
        )
        assert resolved.status_code == 200
        assert resolved.json()["status"] == "RESOLVED"

        # 8. Analytics & Notifications
        assert client.get("/api/analytics").status_code == 200
        assert client.get("/api/notifications").status_code == 200
