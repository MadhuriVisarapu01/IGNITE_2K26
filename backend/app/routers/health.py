"""Health and system readiness endpoints."""

from fastapi import APIRouter

from app.config import get_settings
from app.services.ai_service import get_ai_status
from app.services.firebase_service import firebase_service

router = APIRouter(prefix="/api/health", tags=["Health"])


@router.get("")
def health_check():
    settings = get_settings()
    ai_status = get_ai_status()
    return {
        "status": "ok" if ai_status["loaded"] else "degraded",
        "app": settings.app_name,
        "environment": settings.environment,
        "storage_mode": firebase_service.storage_mode,
        "ai_model_loaded": ai_status["loaded"],
        "ai_metrics": ai_status["metrics"],
        "demo_auth_enabled": settings.allow_demo_auth,
    }
