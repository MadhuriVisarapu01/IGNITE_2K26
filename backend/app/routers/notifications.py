"""System activity and operator notification endpoints."""

from typing import List
from fastapi import APIRouter

from app.schemas import NotificationResponse
from app.services.firebase_service import firebase_service

router = APIRouter(tags=["Notifications"])


@router.get("", response_model=List[NotificationResponse])
@router.get("/", response_model=List[NotificationResponse], include_in_schema=False)
def list_notifications():
    """Return recent command-centre notifications and automation events."""
    return [NotificationResponse(**n) for n in firebase_service.list_notifications()]
