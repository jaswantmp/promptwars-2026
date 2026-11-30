"""Authentication, Candidate registration, logout, and explicit Demo Mode entry endpoints."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from uuid import uuid4

from fastapi import APIRouter, Cookie, Depends, HTTPException, Response, status

from lib.analyzer import utc_now_iso
from lib.config import get_settings
from lib.dependencies import get_repo
from lib.ratelimit import rate_limit
from lib.repository import OfferGuardRepository, make_audit_event
from lib.security import generate_token, hash_password, verify_password
from models.schemas import (
    AuthSessionResponse,
    DemoEntryRequest,
    LoginRequest,
    RegisterRequest,
    SessionRecord,
    UserPublic,
    UserRecord,
)

router = APIRouter(prefix="/api/v1/auth", tags=["Authentication & Demo Entry"])

SESSION_COOKIE = "og_session"
CSRF_COOKIE = "og_csrf"


def _set_session_cookies(response: Response, session: SessionRecord, is_production: bool) -> None:
    max_age = 3600 * get_settings().session_ttl_hours
    response.set_cookie(
        key=SESSION_COOKIE,
        value=session.id,
        httponly=True,
        samesite="lax",
        secure=is_production,
        path="/",
        max_age=max_age,
    )
    response.set_cookie(
        key=CSRF_COOKIE,
        value=session.csrfToken,
        httponly=False,
        samesite="lax",
        secure=is_production,
        path="/",
        max_age=max_age,
    )


def _clear_session_cookies(response: Response) -> None:
    response.delete_cookie(SESSION_COOKIE, path="/")
    response.delete_cookie(CSRF_COOKIE, path="/")


def _to_auth_response(session: SessionRecord, demo_enabled: bool) -> AuthSessionResponse:
    return AuthSessionResponse(
        authenticated=(session.mode == "registered"),
        mode=session.mode,
        namespace=session.namespace,
        user=UserPublic(
            id=session.userId,
            email=session.email,
            name=session.name,
            role=session.role,
            company=session.company,
        ),
        demoEnabled=demo_enabled,
        csrfToken=session.csrfToken,
    )


async def ensure_provisioned_accounts(repo: OfferGuardRepository) -> None:
    """Provision optional Company / HR and Reviewer accounts from environment variables."""
    settings = get_settings()
    if settings.provisioned_hr_email and settings.provisioned_hr_password:
        email = settings.provisioned_hr_email.strip().lower()
        if await repo.get_user_by_email(email) is None:
            await repo.save_user(
                UserRecord(
                    id="USR-HR-1",
                    email=email,
                    name="Provisioned Company HR",
                    role="Company / HR",
                    company=settings.provisioned_hr_company,
                    passwordHash=hash_password(settings.provisioned_hr_password),
                    createdAt=utc_now_iso(),
                )
            )
    if settings.provisioned_reviewer_email and settings.provisioned_reviewer_password:
        email = settings.provisioned_reviewer_email.strip().lower()
        if await repo.get_user_by_email(email) is None:
            await repo.save_user(
                UserRecord(
                    id="USR-REV-1",
                    email=email,
                    name="Provisioned Reviewer",
                    role="Reviewer",
                    company=None,
                    passwordHash=hash_password(settings.provisioned_reviewer_password),
                    createdAt=utc_now_iso(),
                )
            )


@router.post(
    "/register",
    response_model=AuthSessionResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(rate_limit("auth_register", limit=5, window_seconds=60))],
    summary="Register a new Candidate account (privileged roles cannot be self-assigned)",
)
async def register_candidate(
    payload: RegisterRequest,
    response: Response,
    repo: OfferGuardRepository = Depends(get_repo),
) -> AuthSessionResponse:
    existing = await repo.get_user_by_email(payload.email)
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        )

    now = datetime.now(timezone.utc)
    user = UserRecord(
        id=f"USR-{uuid4().hex[:8].upper()}",
        email=payload.email,
        name=payload.name.strip(),
        role="Candidate",
        company=None,
        passwordHash=hash_password(payload.password),
        createdAt=now.isoformat(),
    )
    await repo.save_user(user)

    settings = get_settings()
    session = SessionRecord(
        id=generate_token(32),
        userId=user.id,
        email=user.email,
        name=user.name,
        role="Candidate",
        company=None,
        mode="registered",
        namespace="registered",
        csrfToken=generate_token(24),
        createdAt=now.isoformat(),
        expiresAt=(now + timedelta(hours=settings.session_ttl_hours)).isoformat(),
    )
    await repo.save_session(session)
    await repo.append_audit_event(
        make_audit_event(
            actor=user.email,
            action="Account registered",
            related_record=user.id,
            description=f"Registered new Candidate account {user.email}.",
            namespace="registered",
            owner_id=user.id,
        )
    )
    _set_session_cookies(response, session, settings.is_production)
    return _to_auth_response(session, settings.demo_mode_enabled)


@router.post(
    "/login",
    response_model=AuthSessionResponse,
    dependencies=[Depends(rate_limit("auth_login", limit=10, window_seconds=60))],
    summary="Log in with a registered email and password",
)
async def login(
    payload: LoginRequest,
    response: Response,
    repo: OfferGuardRepository = Depends(get_repo),
) -> AuthSessionResponse:
    user = await repo.get_user_by_email(payload.email)
    if user is None or not verify_password(payload.password, user.passwordHash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )

    settings = get_settings()
    now = datetime.now(timezone.utc)
    session = SessionRecord(
        id=generate_token(32),
        userId=user.id,
        email=user.email,
        name=user.name,
        role=user.role,
        company=user.company,
        mode="registered",
        namespace="registered",
        csrfToken=generate_token(24),
        createdAt=now.isoformat(),
        expiresAt=(now + timedelta(hours=settings.session_ttl_hours)).isoformat(),
    )
    await repo.save_session(session)
    await repo.append_audit_event(
        make_audit_event(
            actor=user.email,
            action="User signed in",
            related_record=user.id,
            description=f"Registered user {user.email} signed in as {user.role}.",
            namespace="registered",
            owner_id=user.id,
        )
    )
    _set_session_cookies(response, session, settings.is_production)
    return _to_auth_response(session, settings.demo_mode_enabled)


@router.post(
    "/demo",
    response_model=AuthSessionResponse,
    summary="Enter isolated Demo Mode with a synthetic demo role",
)
async def enter_demo_mode(
    payload: DemoEntryRequest,
    response: Response,
    repo: OfferGuardRepository = Depends(get_repo),
) -> AuthSessionResponse:
    settings = get_settings()
    if not settings.demo_mode_enabled:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Demo Mode is disabled on this server.",
        )

    now = datetime.now(timezone.utc)
    session = SessionRecord(
        id=generate_token(32),
        userId="demo-user",
        email=f"demo+{payload.role.lower().replace(' / ', '-').replace(' ', '-')}@offerguard.demo",
        name=f"{payload.role} (Demo)",
        role=payload.role,
        company="NovaTech Solutions" if payload.role == "Company / HR" else None,
        mode="demo",
        namespace="demo",
        csrfToken=generate_token(24),
        createdAt=now.isoformat(),
        expiresAt=(now + timedelta(hours=settings.session_ttl_hours)).isoformat(),
    )
    await repo.save_session(session)
    _set_session_cookies(response, session, settings.is_production)
    return _to_auth_response(session, settings.demo_mode_enabled)


@router.post("/logout", summary="Revoke current server-side session and clear cookies")
async def logout(
    response: Response,
    og_session: str | None = Cookie(default=None),
    repo: OfferGuardRepository = Depends(get_repo),
) -> dict[str, str]:
    if og_session:
        await repo.delete_session(og_session)
    _clear_session_cookies(response)
    return {"status": "signed_out"}


@router.get("/me", response_model=AuthSessionResponse, summary="Inspect current session state")
async def get_current_session(
    response: Response,
    og_session: str | None = Cookie(default=None),
    repo: OfferGuardRepository = Depends(get_repo),
) -> AuthSessionResponse:
    settings = get_settings()
    if not og_session:
        return AuthSessionResponse(
            authenticated=False,
            mode="anonymous",
            namespace=None,
            user=None,
            demoEnabled=settings.demo_mode_enabled,
            csrfToken=None,
        )

    session = await repo.get_session(og_session)
    if session is None:
        _clear_session_cookies(response)
        return AuthSessionResponse(
            authenticated=False,
            mode="anonymous",
            namespace=None,
            user=None,
            demoEnabled=settings.demo_mode_enabled,
            csrfToken=None,
        )

    exp = datetime.fromisoformat(session.expiresAt.replace("Z", "+00:00"))
    if exp <= datetime.now(timezone.utc):
        await repo.delete_session(session.id)
        _clear_session_cookies(response)
        return AuthSessionResponse(
            authenticated=False,
            mode="anonymous",
            namespace=None,
            user=None,
            demoEnabled=settings.demo_mode_enabled,
            csrfToken=None,
        )

    return _to_auth_response(session, settings.demo_mode_enabled)
