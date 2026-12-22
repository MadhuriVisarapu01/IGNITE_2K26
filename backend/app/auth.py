"""Authentication and Role-Based Access Control (RBAC) dependencies."""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import time
from typing import Iterable, Optional

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.config import get_settings
from app.schemas import AuthUser, UserRole
from app.services.firebase_service import firebase_service

security = HTTPBearer(auto_error=False)


def create_demo_token(user: AuthUser, ttl_seconds: int = 86400) -> str:
    """Create an HMAC-SHA256 signed token for hackathon demo mode."""
    settings = get_settings()
    payload = {
        "uid": user.uid,
        "email": user.email,
        "name": user.name,
        "role": user.role,
        "auth_provider": "demo",
        "exp": int(time.time()) + ttl_seconds,
    }
    encoded_payload = base64.urlsafe_b64encode(
        json.dumps(payload, separators=(",", ":")).encode("utf-8")
    ).decode("utf-8")
    signature = hmac.new(
        settings.demo_auth_secret.encode("utf-8"),
        encoded_payload.encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()
    return f"demo.{encoded_payload}.{signature}"


def _verify_demo_token(token: str) -> AuthUser:
    settings = get_settings()
    if not settings.allow_demo_auth:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Demo authentication is disabled in this environment.",
        )

    parts = token.split(".")
    if len(parts) != 3 or parts[0] != "demo":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid demo token format.",
        )

    _, encoded_payload, signature = parts
    expected_sig = hmac.new(
        settings.demo_auth_secret.encode("utf-8"),
        encoded_payload.encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()

    if not hmac.compare_digest(signature, expected_sig):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid token signature.",
        )

    try:
        payload = json.loads(base64.urlsafe_b64decode(encoded_payload.encode("utf-8")))
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Malformed token payload.",
        ) from exc

    if int(payload.get("exp", 0)) < int(time.time()):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session token expired. Please sign in again.",
        )

    return AuthUser(
        uid=payload["uid"],
        email=payload.get("email"),
        name=payload["name"],
        role=payload["role"],
        auth_provider="demo",
    )


def get_current_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(security),
) -> AuthUser:
    """Verify either a Firebase ID token or a signed hackathon demo token."""
    if credentials is None or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required. Please sign in.",
        )

    token = credentials.credentials.strip()
    if token.startswith("demo."):
        return _verify_demo_token(token)

    try:
        decoded = firebase_service.verify_firebase_token(token)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired Firebase ID token.",
        ) from exc

    uid = decoded["uid"]
    role = decoded.get("role") or firebase_service.get_user_role(uid, default_role="citizen")
    if role not in ("citizen", "responder", "admin"):
        role = "citizen"

    return AuthUser(
        uid=uid,
        email=decoded.get("email"),
        name=decoded.get("name") or decoded.get("email") or "Citizen User",
        role=role,  # type: ignore[arg-type]
        auth_provider="firebase",
    )


def require_roles(*allowed_roles: UserRole):
    """Dependency factory enforcing Role-Based Access Control."""

    def _checker(user: AuthUser = Depends(get_current_user)) -> AuthUser:
        if user.role not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Access denied. Required role: {', '.join(allowed_roles)}.",
            )
        return user

    return _checker
