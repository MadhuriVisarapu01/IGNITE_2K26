"""Authentication routes for Firebase & Hackathon Demo Mode."""

import hashlib
from fastapi import APIRouter, Depends, HTTPException, status

from app.auth import create_demo_token, get_current_user
from app.config import get_settings
from app.schemas import AuthSessionResponse, AuthUser, DemoLoginRequest

router = APIRouter(prefix="/api/auth", tags=["Authentication"])


@router.post("/demo-login", response_model=AuthSessionResponse)
def demo_login(payload: DemoLoginRequest):
    """Issue a signed session token for simulated hackathon roles."""
    settings = get_settings()
    if not settings.allow_demo_auth:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Demo login is disabled. Use Firebase Authentication.",
        )

    uid_hash = hashlib.sha256(f"{payload.email}:{payload.role}".encode("utf-8")).hexdigest()[:12]
    user = AuthUser(
        uid=f"demo-{payload.role}-{uid_hash}",
        email=payload.email.strip(),
        name=payload.name.strip(),
        role=payload.role,
        auth_provider="demo",
    )
    token = create_demo_token(user)
    return AuthSessionResponse(token=token, user=user)


@router.get("/me", response_model=AuthUser)
def get_me(current_user: AuthUser = Depends(get_current_user)):
    """Return the authenticated user's profile and role."""
    return current_user
