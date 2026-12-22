"""Firebase Firestore & Admin SDK service with local JSON fallback for dev."""

from __future__ import annotations

import json
import threading
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

import firebase_admin
from firebase_admin import auth as fb_auth
from firebase_admin import credentials, firestore

from app.config import BACKEND_DIR, get_settings
from app.services.ai_service import classify_incident
from app.services.incident_intelligence import assess_urgency, compute_spatial_clusters
from app.services.realtime_bus import realtime_bus

LOCAL_STORE_PATH = BACKEND_DIR / "local_data.json"
_lock = threading.Lock()


class FirebaseService:
    """Encapsulates Firestore persistence across all RAKSHA AI 2.0 collections."""

    def __init__(self) -> None:
        self._db = None
        self._initialized = False
        self._mode = "uninitialized"

    def initialize(self) -> None:
        if self._initialized:
            return
        settings = get_settings()
        cred_path = settings.firebase_service_account_path.strip()

        if cred_path and Path(cred_path).exists():
            if not firebase_admin._apps:
                cred = credentials.Certificate(cred_path)
                firebase_admin.initialize_app(
                    cred,
                    {"projectId": settings.firebase_project_id}
                    if settings.firebase_project_id
                    else None,
                )
            self._db = firestore.client()
            self._mode = "firestore"
            self._ensure_firestore_resources_seed()
        else:
            self._mode = "local_dev_fallback"
            self._ensure_local_seed()

        self._initialized = True

    @property
    def storage_mode(self) -> str:
        return self._mode

    @property
    def is_firebase_active(self) -> bool:
        return self._mode == "firestore"

    def verify_firebase_token(self, id_token: str) -> Dict[str, Any]:
        if not self.is_firebase_active:
            raise RuntimeError("Firebase Admin SDK is not configured in this environment.")
        return fb_auth.verify_id_token(id_token)

    def get_user_role(self, uid: str, default_role: str = "citizen") -> str:
        if self.is_firebase_active and self._db is not None:
            doc = self._db.collection("users").document(uid).get()
            if doc.exists:
                data = doc.to_dict() or {}
                return str(data.get("role", default_role))
        return default_role

    # ------------------------------------------------------------------
    # Generic Collection Helpers (Local Fallback + Firestore)
    # ------------------------------------------------------------------
    def _read_store(self) -> Dict[str, Any]:
        if not LOCAL_STORE_PATH.exists():
            return {
                "incidents": [],
                "resources": [],
                "optimization_runs": [],
                "notifications": [],
                "incident_history": [],
            }
        try:
            data = json.loads(LOCAL_STORE_PATH.read_text(encoding="utf-8"))
            for key in ("incidents", "resources", "optimization_runs", "notifications", "incident_history", "volunteers", "urgency_configs"):
                data.setdefault(key, [])
            return data
        except json.JSONDecodeError:
            return {
                "incidents": [],
                "resources": [],
                "optimization_runs": [],
                "notifications": [],
                "incident_history": [],
                "volunteers": [],
                "urgency_configs": [],
            }

    def _write_store(self, data: Dict[str, Any]) -> None:
        LOCAL_STORE_PATH.write_text(json.dumps(data, indent=2), encoding="utf-8")

    # ------------------------------------------------------------------
    # Incident CRUD
    # ------------------------------------------------------------------
    def list_incidents(
        self,
        status: Optional[str] = None,
        category: Optional[str] = None,
        priority: Optional[str] = None,
    ) -> List[Dict[str, Any]]:
        if self.is_firebase_active and self._db is not None:
            query = self._db.collection("incidents").order_by(
                "created_at", direction=firestore.Query.DESCENDING
            )
            docs = [doc.to_dict() for doc in query.stream()]
        else:
            docs = self._read_store()["incidents"]
            docs.sort(key=lambda item: (item.get("urgency_score", 0), item.get("created_at", "")), reverse=True)

        # Compute spatial clusters dynamically
        if docs:
            clusters = compute_spatial_clusters(docs)
            for d in docs:
                inc_id = str(d.get("incident_id") or d.get("id"))
                d["cluster_id"] = clusters.get(inc_id)

        if status:
            s_up = status.upper()
            docs = [d for d in docs if str(d.get("status", "")).upper() == s_up]
        if category:
            c_low = category.lower()
            docs = [
                d
                for d in docs
                if str(d.get("category") or d.get("ai_classification", {}).get("predicted_category", "")).lower() == c_low
            ]
        if priority:
            p_up = priority.upper()
            docs = [d for d in docs if str(d.get("priority", "")).upper() == p_up]
        return docs

    def get_incident(self, incident_id: str) -> Optional[Dict[str, Any]]:
        if self.is_firebase_active and self._db is not None:
            doc = self._db.collection("incidents").document(incident_id).get()
            return doc.to_dict() if doc.exists else None

        for item in self._read_store()["incidents"]:
            if item.get("id") == incident_id or item.get("incident_id") == incident_id:
                return item
        return None

    def get_incident_by_client_id(self, client_report_id: str) -> Optional[Dict[str, Any]]:
        if not client_report_id:
            return None
        if self.is_firebase_active and self._db is not None:
            docs = (
                self._db.collection("incidents")
                .where("client_report_id", "==", client_report_id)
                .limit(1)
                .stream()
            )
            for doc in docs:
                return doc.to_dict()
            return None
        for item in self.list_incidents():
            if item.get("client_report_id") == client_report_id:
                return item
        return None

    # ------------------------------------------------------------------
    # Community Volunteers CRUD
    # ------------------------------------------------------------------
    def list_volunteers(self) -> List[Dict[str, Any]]:
        if self.is_firebase_active and self._db is not None:
            return [doc.to_dict() for doc in self._db.collection("volunteers").stream()]
        return self._read_store()["volunteers"]

    def get_volunteer(self, volunteer_id: str) -> Optional[Dict[str, Any]]:
        if self.is_firebase_active and self._db is not None:
            doc = self._db.collection("volunteers").document(volunteer_id).get()
            return doc.to_dict() if doc.exists else None
        for v in self._read_store()["volunteers"]:
            if v.get("volunteer_id") == volunteer_id:
                return v
        return None

    def create_volunteer(self, payload: Dict[str, Any]) -> Dict[str, Any]:
        now = datetime.now(timezone.utc).isoformat()
        vol_id = f"VOL-{uuid.uuid4().hex[:6].upper()}"
        record = {"volunteer_id": vol_id, **payload, "created_at": now, "updated_at": now}
        if self.is_firebase_active and self._db is not None:
            self._db.collection("volunteers").document(vol_id).set(record)
        else:
            with _lock:
                store = self._read_store()
                store["volunteers"].insert(0, record)
                self._write_store(store)
        return record

    def update_volunteer(self, volunteer_id: str, updates: Dict[str, Any]) -> Optional[Dict[str, Any]]:
        now = datetime.now(timezone.utc).isoformat()
        updates["updated_at"] = now
        if self.is_firebase_active and self._db is not None:
            ref = self._db.collection("volunteers").document(volunteer_id)
            if not ref.get().exists:
                return None
            ref.update(updates)
            return ref.get().to_dict()
        with _lock:
            store = self._read_store()
            for idx, v in enumerate(store["volunteers"]):
                if v.get("volunteer_id") == volunteer_id:
                    store["volunteers"][idx] = {**v, **updates}
                    self._write_store(store)
                    return store["volunteers"][idx]
        return None

    def create_incident(self, payload: Dict[str, Any]) -> Dict[str, Any]:
        now = datetime.now(timezone.utc).isoformat()
        incident_id = f"INC-{uuid.uuid4().hex[:8].upper()}"
        record = {
            "id": incident_id,
            "incident_id": incident_id,
            **payload,
            "status": payload.get("status", "REPORTED"),
            "accepted_by_uid": None,
            "accepted_by_name": None,
            "responder_notes": None,
            "created_at": now,
            "updated_at": now,
        }

        if self.is_firebase_active and self._db is not None:
            self._db.collection("incidents").document(incident_id).set(record)
        else:
            with _lock:
                store = self._read_store()
                store["incidents"].insert(0, record)
                store["incident_history"].insert(
                    0,
                    {
                        "incident_id": incident_id,
                        "event": "CREATED",
                        "status": record["status"],
                        "timestamp": now,
                    },
                )
                self._write_store(store)
        realtime_bus.publish("INCIDENT_CREATED", {"incident_id": incident_id})
        return record

    def update_incident(self, incident_id: str, updates: Dict[str, Any]) -> Optional[Dict[str, Any]]:
        now = datetime.now(timezone.utc).isoformat()
        updates["updated_at"] = now

        if self.is_firebase_active and self._db is not None:
            ref = self._db.collection("incidents").document(incident_id)
            if not ref.get().exists:
                return None
            ref.update(updates)
            return ref.get().to_dict()

        with _lock:
            store = self._read_store()
            for idx, item in enumerate(store["incidents"]):
                if item.get("id") == incident_id or item.get("incident_id") == incident_id:
                    store["incidents"][idx] = {**item, **updates}
                    store["incident_history"].insert(
                        0,
                        {
                            "incident_id": incident_id,
                            "event": "UPDATED",
                            "updates": updates,
                            "timestamp": now,
                        },
                    )
                    self._write_store(store)
                    realtime_bus.publish("INCIDENT_UPDATED", {"incident_id": incident_id})
                    return store["incidents"][idx]
        return None

    # ------------------------------------------------------------------
    # Resource CRUD (Ambulances, Fire Units, Rescue Teams, Hospitals)
    # ------------------------------------------------------------------
    def list_resources(self) -> List[Dict[str, Any]]:
        if self.is_firebase_active and self._db is not None:
            return [doc.to_dict() for doc in self._db.collection("resources").stream()]
        return self._read_store()["resources"]

    def get_resource(self, resource_id: str) -> Optional[Dict[str, Any]]:
        if self.is_firebase_active and self._db is not None:
            doc = self._db.collection("resources").document(resource_id).get()
            return doc.to_dict() if doc.exists else None
        for res in self._read_store()["resources"]:
            if res.get("resource_id") == resource_id:
                return res
        return None

    def create_resource(self, payload: Dict[str, Any]) -> Dict[str, Any]:
        now = datetime.now(timezone.utc).isoformat()
        res_id = f"RES-{uuid.uuid4().hex[:6].upper()}"
        record = {
            "resource_id": res_id,
            **payload,
            "current_assignment": None,
            "updated_at": now,
        }
        if self.is_firebase_active and self._db is not None:
            self._db.collection("resources").document(res_id).set(record)
        else:
            with _lock:
                store = self._read_store()
                store["resources"].append(record)
                self._write_store(store)
        realtime_bus.publish("INCIDENT_CREATED", {"incident_id": incident_id})
        return record

    def update_resource(self, resource_id: str, updates: Dict[str, Any]) -> Optional[Dict[str, Any]]:
        now = datetime.now(timezone.utc).isoformat()
        updates["updated_at"] = now
        if self.is_firebase_active and self._db is not None:
            ref = self._db.collection("resources").document(resource_id)
            if not ref.get().exists:
                return None
            ref.update(updates)
            return ref.get().to_dict()

        with _lock:
            store = self._read_store()
            for idx, res in enumerate(store["resources"]):
                if res.get("resource_id") == resource_id:
                    store["resources"][idx] = {**res, **updates}
                    self._write_store(store)
                    realtime_bus.publish("RESOURCE_UPDATED", {"resource_id": resource_id})
                    return store["resources"][idx]
        return None

    # ------------------------------------------------------------------
    # Optimization Runs & Notifications
    # ------------------------------------------------------------------
    def save_optimization_run(self, run_dict: Dict[str, Any]) -> None:
        if self.is_firebase_active and self._db is not None:
            self._db.collection("optimization_runs").document(run_dict["run_id"]).set(run_dict)
            return
        with _lock:
            store = self._read_store()
            store["optimization_runs"].insert(0, run_dict)
            store["optimization_runs"] = store["optimization_runs"][:25]
            self._write_store(store)
        realtime_bus.publish("OPTIMIZATION_UPDATED", {"run_id": run_dict.get("run_id")})

    def get_latest_optimization_run(self) -> Optional[Dict[str, Any]]:
        if self.is_firebase_active and self._db is not None:
            docs = (
                self._db.collection("optimization_runs")
                .order_by("created_at", direction=firestore.Query.DESCENDING)
                .limit(1)
                .stream()
            )
            for d in docs:
                return d.to_dict()
            return None
        runs = self._read_store()["optimization_runs"]
        return runs[0] if runs else None

    def approve_assignment(self, assignment_id: str, approver_uid: str, approver_name: str) -> Optional[Dict[str, Any]]:
        latest = self.get_latest_optimization_run()
        if not latest:
            return None

        target_assignment = None
        for asg in latest.get("recommended_assignments", []):
            if asg["assignment_id"] == assignment_id:
                asg["approval_status"] = "APPROVED"
                target_assignment = asg
                break

        if not target_assignment:
            return None

        # Save updated run
        if self.is_firebase_active and self._db is not None:
            self._db.collection("optimization_runs").document(latest["run_id"]).set(latest)
        else:
            with _lock:
                store = self._read_store()
                if store["optimization_runs"]:
                    store["optimization_runs"][0] = latest
                self._write_store(store)

        inc_before = self.get_incident(target_assignment["incident_id"])
        reporter_uid = inc_before.get("reporter_uid") if inc_before else None

        # Update incident & resource
        self.update_incident(
            target_assignment["incident_id"],
            {
                "status": "ASSIGNED",
                "assigned_resource": target_assignment["resource_id"],
                "accepted_by_uid": approver_uid,
                "accepted_by_name": f"{target_assignment['resource_name']} (Approved by {approver_name})",
                "human_verified": True,
            },
        )
        self.update_resource(
            target_assignment["resource_id"],
            {
                "availability": "ASSIGNED",
                "current_assignment": target_assignment["incident_id"],
            },
        )
        self.add_notification(
            ntype="INCIDENT_ACCEPTED",
            severity="INFO",
            title=f"Your Report {target_assignment['incident_id']} Was Accepted",
            message=f"{target_assignment['resource_name']} was assigned to your report (~{target_assignment['estimated_travel_time_min']} min ETA).",
            incident_id=target_assignment["incident_id"],
            target_uid=reporter_uid,
            target_role="citizen",
        )
        return target_assignment

    def reject_assignment(self, assignment_id: str, operator_name: str, reason: str = "") -> Optional[Dict[str, Any]]:
        latest = self.get_latest_optimization_run()
        if not latest:
            return None
        target = None
        for asg in latest.get("recommended_assignments", []):
            if asg["assignment_id"] == assignment_id:
                asg["approval_status"] = "REJECTED"
                asg["operator_decision_by"] = operator_name
                asg["operator_decision_reason"] = reason or "Rejected by operator"
                asg["operator_decision_at"] = datetime.now(timezone.utc).isoformat()
                target = asg
                break
        if not target:
            return None
        self.save_optimization_run(latest)
        return target

    def get_active_urgency_weights(self) -> Optional[Dict[str, Any]]:
        if self.is_firebase_active and self._db is not None:
            docs = (
                self._db.collection("urgency_configs")
                .order_by("created_at", direction=firestore.Query.DESCENDING)
                .limit(1)
                .stream()
            )
            for d in docs:
                return d.to_dict()
            return None
        configs = self._read_store().get("urgency_configs", [])
        return configs[0] if configs else None

    def save_urgency_weights(self, weights: Dict[str, float], updated_by: str) -> Dict[str, Any]:
        now = datetime.now(timezone.utc).isoformat()
        existing = self.list_urgency_config_history()
        record = {
            "version": len(existing) + 1,
            "weights": weights,
            "updated_by": updated_by,
            "created_at": now,
        }
        if self.is_firebase_active and self._db is not None:
            self._db.collection("urgency_configs").document(f"v{record['version']}").set(record)
        else:
            with _lock:
                store = self._read_store()
                store["urgency_configs"].insert(0, record)
                self._write_store(store)
        return record

    def list_urgency_config_history(self) -> List[Dict[str, Any]]:
        if self.is_firebase_active and self._db is not None:
            docs = (
                self._db.collection("urgency_configs")
                .order_by("created_at", direction=firestore.Query.DESCENDING)
                .limit(20)
                .stream()
            )
            return [d.to_dict() for d in docs]
        return self._read_store().get("urgency_configs", [])

    def add_notification(
        self,
        ntype: str,
        severity: str,
        title: str,
        message: str,
        incident_id: Optional[str] = None,
        target_uid: Optional[str] = None,
        target_role: Optional[str] = None,
    ) -> Dict[str, Any]:
        now = datetime.now(timezone.utc).isoformat()
        notif = {
            "id": f"NTF-{uuid.uuid4().hex[:8].upper()}",
            "type": ntype,
            "severity": severity,
            "title": title,
            "message": message,
            "incident_id": incident_id,
            "target_uid": target_uid,
            "target_role": target_role,
            "read": False,
            "created_at": now,
        }
        if self.is_firebase_active and self._db is not None:
            self._db.collection("notifications").document(notif["id"]).set(notif)
        else:
            with _lock:
                store = self._read_store()
                store["notifications"].insert(0, notif)
                store["notifications"] = store["notifications"][:50]
                self._write_store(store)
        realtime_bus.publish("NOTIFICATION_CREATED", {"notification_id": notif["id"], "type": ntype})
        return notif

    def list_notifications(self) -> List[Dict[str, Any]]:
        if self.is_firebase_active and self._db is not None:
            docs = (
                self._db.collection("notifications")
                .order_by("created_at", direction=firestore.Query.DESCENDING)
                .limit(30)
                .stream()
            )
            return [d.to_dict() for d in docs]
        return self._read_store()["notifications"]

    def reset_simulation(self) -> None:
        if not self.is_firebase_active:
            if LOCAL_STORE_PATH.exists():
                LOCAL_STORE_PATH.unlink()
            self._ensure_local_seed()

    # ------------------------------------------------------------------
    # Initial Seed Data (Explicitly Simulated)
    # ------------------------------------------------------------------
    def _ensure_firestore_resources_seed(self) -> None:
        """Seed initial simulated resources into Firestore if the collection is empty."""
        if self._db is None:
            return
        existing = list(self._db.collection("resources").limit(1).stream())
        if existing:
            return
        now = datetime.now(timezone.utc).isoformat()
        defaults = [
            {"resource_id": "RES-AMB01", "name": "Ambulance Alpha-1 (Simulated)", "category": "AMBULANCE", "latitude": 12.9784, "longitude": 77.5998, "availability": "AVAILABLE", "capacity": 1, "capabilities": ["ALS", "CARDIAC", "TRAUMA"], "current_assignment": None, "is_simulated": True, "updated_at": now},
            {"resource_id": "RES-AMB02", "name": "Ambulance Bravo-2 (Simulated)", "category": "AMBULANCE", "latitude": 12.9631, "longitude": 77.6152, "availability": "AVAILABLE", "capacity": 1, "capabilities": ["BLS", "TRAUMA"], "current_assignment": None, "is_simulated": True, "updated_at": now},
            {"resource_id": "RES-FIRE01", "name": "Fire Engine Unit-1 (Simulated)", "category": "FIRE_UNIT", "latitude": 12.9675, "longitude": 77.5891, "availability": "AVAILABLE", "capacity": 1, "capabilities": ["SUPPRESSION", "ELECTRICAL_FIRE", "HAZMAT"], "current_assignment": None, "is_simulated": True, "updated_at": now},
            {"resource_id": "RES-RSC01", "name": "Rescue Squad Delta-1 (Simulated)", "category": "RESCUE_TEAM", "latitude": 12.9710, "longitude": 77.6180, "availability": "AVAILABLE", "capacity": 1, "capabilities": ["EXTRICATION", "FLOOD_RESCUE", "ROAD_CLEARANCE"], "current_assignment": None, "is_simulated": True, "updated_at": now},
            {"resource_id": "RES-MED01", "name": "Mobile Medical Team-1 (Simulated)", "category": "MEDICAL_TEAM", "latitude": 12.9840, "longitude": 77.6020, "availability": "AVAILABLE", "capacity": 1, "capabilities": ["TRIAGE", "FIRST_AID"], "current_assignment": None, "is_simulated": True, "updated_at": now},
            {"resource_id": "RES-HOSP01", "name": "City Central Trauma Hospital (Simulated)", "category": "HOSPITAL", "latitude": 12.9792, "longitude": 77.5912, "availability": "AVAILABLE", "capacity": 5, "capabilities": ["ICU", "TRAUMA_CENTER", "BURN_UNIT"], "current_assignment": None, "is_simulated": True, "updated_at": now},
        ]
        for res in defaults:
            self._db.collection("resources").document(res["resource_id"]).set(res)

    def _ensure_local_seed(self) -> None:
        if LOCAL_STORE_PATH.exists():
            return

        now = datetime.now(timezone.utc)
        raw_incidents = [
            {
                "id": "INC-DEMO1001",
                "incident_id": "INC-DEMO1001",
                "title": "Two-car collision near MG Road Junction",
                "description": "Two cars collided head-on at the highway intersection, airbags deployed and debris on road.",
                "latitude": 12.9756,
                "longitude": 77.6066,
                "location_address": "MG Road & Brigade Rd Junction, Bengaluru",
                "status": "REPORTED",
                "human_verified": False,
                "assigned_resource": None,
                "image_urls": [],
                "is_simulated": True,
                "reporter_uid": "demo-citizen-1",
                "reporter_name": "Aarav Sharma",
                "reporter_phone": "+91-98000-11101",
                "accepted_by_uid": None,
                "accepted_by_name": None,
                "responder_notes": None,
                "created_at": (now - timedelta(minutes=18)).isoformat(),
                "updated_at": (now - timedelta(minutes=18)).isoformat(),
            },
            {
                "id": "INC-DEMO1002",
                "incident_id": "INC-DEMO1002",
                "title": "Electrical transformer fire behind market block",
                "description": "Electrical short circuit sparked a fire in the basement transformer room with thick smoke.",
                "latitude": 12.9698,
                "longitude": 77.5946,
                "location_address": "KR Market Commercial Block, Bengaluru",
                "status": "REPORTED",
                "human_verified": False,
                "assigned_resource": None,
                "image_urls": [],
                "is_simulated": True,
                "reporter_uid": "demo-citizen-2",
                "reporter_name": "Priya Nair",
                "reporter_phone": "+91-98000-11102",
                "accepted_by_uid": None,
                "accepted_by_name": None,
                "responder_notes": None,
                "created_at": (now - timedelta(minutes=25)).isoformat(),
                "updated_at": (now - timedelta(minutes=25)).isoformat(),
            },
            {
                "id": "INC-DEMO1003",
                "incident_id": "INC-DEMO1003",
                "title": "Commuter collapsed with chest pain at metro gate",
                "description": "Elderly man collapsed on the sidewalk, clutching his chest and not breathing properly.",
                "latitude": 12.9815,
                "longitude": 77.6102,
                "location_address": "Cubbon Park Metro Gate 2, Bengaluru",
                "status": "REPORTED",
                "human_verified": False,
                "assigned_resource": None,
                "image_urls": [],
                "is_simulated": True,
                "reporter_uid": "demo-citizen-3",
                "reporter_name": "Rohan Verma",
                "reporter_phone": "+91-98000-11103",
                "accepted_by_uid": None,
                "accepted_by_name": None,
                "responder_notes": None,
                "created_at": (now - timedelta(minutes=10)).isoformat(),
                "updated_at": (now - timedelta(minutes=10)).isoformat(),
            },
            {
                "id": "INC-DEMO1004",
                "incident_id": "INC-DEMO1004",
                "title": "Fallen tree blocking expressway lanes",
                "description": "Fallen banyan tree blocking all three lanes of the expressway causing severe gridlock.",
                "latitude": 12.9592,
                "longitude": 77.6214,
                "location_address": "Koramangala Inner Ring Road, Bengaluru",
                "status": "RESOLVED",
                "human_verified": True,
                "assigned_resource": "RES-RSC01",
                "image_urls": [],
                "is_simulated": True,
                "reporter_uid": "demo-citizen-4",
                "reporter_name": "Meera Iyer",
                "reporter_phone": "+91-98000-11104",
                "accepted_by_uid": "demo-responder-1",
                "accepted_by_name": "Rescue Squad Delta-1 (Simulated)",
                "responder_notes": "Road cleared by simulated municipal crew.",
                "created_at": (now - timedelta(hours=3)).isoformat(),
                "updated_at": (now - timedelta(hours=1)).isoformat(),
            },
        ]

        for sample in raw_incidents:
            ai = classify_incident(sample["description"])
            prio, score, indicators = assess_urgency(
                sample["description"], ai.predicted_category, ai.confidence
            )
            sample["ai_classification"] = ai.model_dump()
            sample["ai_confidence"] = ai.confidence
            sample["category"] = ai.predicted_category.upper()
            sample["priority"] = prio
            sample["urgency_score"] = score
            sample["urgency_indicators"] = indicators

        resources = [
            {
                "resource_id": "RES-AMB01",
                "name": "Ambulance Alpha-1 (Simulated)",
                "category": "AMBULANCE",
                "latitude": 12.9784,
                "longitude": 77.5998,
                "availability": "AVAILABLE",
                "capacity": 1,
                "capabilities": ["ALS", "CARDIAC", "TRAUMA"],
                "current_assignment": None,
                "is_simulated": True,
                "updated_at": now.isoformat(),
            },
            {
                "resource_id": "RES-AMB02",
                "name": "Ambulance Bravo-2 (Simulated)",
                "category": "AMBULANCE",
                "latitude": 12.9631,
                "longitude": 77.6152,
                "availability": "AVAILABLE",
                "capacity": 1,
                "capabilities": ["BLS", "TRAUMA"],
                "current_assignment": None,
                "is_simulated": True,
                "updated_at": now.isoformat(),
            },
            {
                "resource_id": "RES-FIRE01",
                "name": "Fire Engine Unit-1 (Simulated)",
                "category": "FIRE_UNIT",
                "latitude": 12.9675,
                "longitude": 77.5891,
                "availability": "AVAILABLE",
                "capacity": 1,
                "capabilities": ["SUPPRESSION", "ELECTRICAL_FIRE", "HAZMAT"],
                "current_assignment": None,
                "is_simulated": True,
                "updated_at": now.isoformat(),
            },
            {
                "resource_id": "RES-RSC01",
                "name": "Rescue Squad Delta-1 (Simulated)",
                "category": "RESCUE_TEAM",
                "latitude": 12.9710,
                "longitude": 77.6180,
                "availability": "AVAILABLE",
                "capacity": 1,
                "capabilities": ["EXTRICATION", "FLOOD_RESCUE", "ROAD_CLEARANCE"],
                "current_assignment": None,
                "is_simulated": True,
                "updated_at": now.isoformat(),
            },
            {
                "resource_id": "RES-MED01",
                "name": "Mobile Medical Team-1 (Simulated)",
                "category": "MEDICAL_TEAM",
                "latitude": 12.9840,
                "longitude": 77.6020,
                "availability": "AVAILABLE",
                "capacity": 1,
                "capabilities": ["TRIAGE", "FIRST_AID"],
                "current_assignment": None,
                "is_simulated": True,
                "updated_at": now.isoformat(),
            },
            {
                "resource_id": "RES-HOSP01",
                "name": "City Central Trauma Hospital (Simulated)",
                "category": "HOSPITAL",
                "latitude": 12.9792,
                "longitude": 77.5912,
                "availability": "AVAILABLE",
                "capacity": 5,
                "capabilities": ["ICU", "TRAUMA_CENTER", "BURN_UNIT"],
                "current_assignment": None,
                "is_simulated": True,
                "updated_at": now.isoformat(),
            },
        ]

        self._write_store(
            {
                "incidents": raw_incidents,
                "resources": resources,
                "optimization_runs": [],
                "notifications": [
                    {
                        "id": "NTF-INIT01",
                        "type": "SYSTEM_READY",
                        "severity": "INFO",
                        "title": "RAKSHA AI 2.0 Command Centre Online",
                        "message": "Simulated resources and ML triage engine initialized. Ready for optimization.",
                        "incident_id": None,
                        "read": False,
                        "created_at": now.isoformat(),
                    }
                ],
                "incident_history": [],
            }
        )


firebase_service = FirebaseService()
