"""Explicit server-side authorization boundary (demo header-based, NOT production auth).

Production deployment MUST replace get_actor_context with verified JWT / session
authentication before exposing privileged issuer or reviewer actions.
"""

from __future__ import annotations

from dataclasses import dataclass
from fastapi import Depends, Header, HTTPException, status

from models.schemas import DemoRole

VALID_ROLES: set[str] = {"Candidate", "Company / HR", "Reviewer", "Recipient Preview"}


@dataclass(frozen=True)
class ActorContext:
    role: DemoRole
    actor_id: str
    is_authenticated: bool = False


async def get_actor_context(
    x_demo_role: str | None = Header(default=None, alias="X-Demo-Role"),
    x_actor_id: str | None = Header(default=None, alias="X-Actor-Id"),
) -> ActorContext:
    """Resolve the caller's demo role from request headers.

    NOTE: Header-supplied roles are an explicit demo boundary for local hackathon testing
    and are NOT secure authentication.
    """
    role = (x_demo_role or "Candidate").strip()
    if role not in VALID_ROLES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid X-Demo-Role '{role}'. Allowed: {sorted(VALID_ROLES)}",
        )
    actor_id = (x_actor_id or "demo-actor").strip()[:100] or "demo-actor"
    return ActorContext(role=role, actor_id=actor_id, is_authenticated=False)  # type: ignore[arg-type]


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
