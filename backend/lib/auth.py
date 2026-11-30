"""Server-validated session & demo-mode authorization boundary.

- Registered sessions authenticate via HttpOnly `og_session` cookie + CSRF token
  (`X-CSRF-Token` matching `og_csrf` cookie and session `csrfToken`).
- Forged `X-Demo-Role` headers NEVER elevate or alter a registered user's privileges.
- Demo sessions are strictly isolated to `namespace="demo"` and cannot access
  `namespace="registered"` records.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Literal

from fastapi import Cookie, Depends, Header, HTTPException, Request, status

from lib.config import get_settings
from lib.dependencies import get_repo
from lib.repository import OfferGuardRepository
from lib.security import verify_csrf
from models.schemas import DemoRole, Namespace

VALID_ROLES: set[str] = {"Candidate", "Company / HR", "Reviewer", "Recipient Preview"}


@dataclass(frozen=True)
class ActorContext:
    role: DemoRole
    actor_id: str
    user_id: str = "demo-user"
    email: str | None = None
    company: str | None = None
    mode: Literal["registered", "demo"] = "demo"
    namespace: Namespace = "demo"
    is_authenticated: bool = False


async def get_actor_context(
    request: Request,
    og_session: str | None = Cookie(default=None),
    og_csrf: str | None = Cookie(default=None),
    x_csrf_token: str | None = Header(default=None, alias="X-CSRF-Token"),
    x_demo_role: str | None = Header(default=None, alias="X-Demo-Role"),
    repo: OfferGuardRepository = Depends(get_repo),
) -> ActorContext:
    if og_session:
        session = await repo.get_session(og_session)
        if session is None:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Session is invalid or has been signed out.",
            )
        exp = datetime.fromisoformat(session.expiresAt.replace("Z", "+00:00"))
        if exp <= datetime.now(timezone.utc):
            await repo.delete_session(session.id)
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Session has expired; please sign in again.",
            )

        if request.method not in ("GET", "HEAD", "OPTIONS") and not request.url.path.startswith("/api/v1/auth/"):
            if not verify_csrf(og_csrf, x_csrf_token, session.csrfToken):
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="CSRF token missing or invalid.",
                )

        # Forged X-Demo-Role is completely ignored when a server session exists.
        return ActorContext(
            role=session.role,
            actor_id=session.email if session.mode == "registered" else session.role,
            user_id=session.userId,
            email=session.email,
            company=session.company,
            mode=session.mode,
            namespace=session.namespace,
            is_authenticated=(session.mode == "registered"),
        )

    settings = get_settings()
    if settings.is_production or not settings.demo_mode_enabled:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required.",
        )

    role = (x_demo_role or "Candidate").strip()
    if role not in VALID_ROLES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid X-Demo-Role '{role}'. Allowed: {sorted(VALID_ROLES)}",
        )
    return ActorContext(
        role=role,  # type: ignore[arg-type]
        actor_id=role,
        user_id="demo-user",
        email=None,
        company=None,
        mode="demo",
        namespace="demo",
        is_authenticated=False,
    )


async def require_issuer(actor: ActorContext = Depends(get_actor_context)) -> ActorContext:
    if actor.role != "Company / HR":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Issuer actions require the 'Company / HR' role.",
        )
    return actor


async def require_reviewer(actor: ActorContext = Depends(get_actor_context)) -> ActorContext:
    if actor.role != "Reviewer":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Reviewer actions require the 'Reviewer' role.",
        )
    return actor
