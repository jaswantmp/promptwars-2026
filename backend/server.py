"""OfferGuard AI FastAPI application entrypoint."""

from __future__ import annotations

import asyncio
import logging
from contextlib import asynccontextmanager, suppress

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from starlette.middleware.cors import CORSMiddleware

from lib.config import get_settings
from lib.db import db_manager
from lib.repository import InMemoryRepository, MongoRepository, StorageError
from lib.seed import seed_repository
from routers import activity, auth, health, offers, reports, reviewer, sharing, verification

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
)
logger = logging.getLogger(__name__)

settings = get_settings()


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Fail safely at boot if APP_ENV=production lacks SECRET_KEY.
    _ = settings.effective_secret_key

    app.state.db_manager = db_manager
    if db_manager.db is not None:
        app.state.repo = MongoRepository(db_manager.db)
        app.state.index_task = asyncio.create_task(db_manager.ensure_indexes())
        if settings.demo_seed_enabled:
            try:
                counts = await seed_repository(app.state.repo)
                logger.info("Demo seed check complete: %s", counts)
            except Exception as exc:
                logger.warning("Demo seed skipped (database unreachable at boot): %s", exc)
    else:
        app.state.repo = InMemoryRepository(seed=settings.demo_seed_enabled)
        app.state.index_task = None

    try:
        await auth.ensure_provisioned_accounts(app.state.repo)
    except Exception as exc:
        logger.warning("Provisioned account setup skipped: %s", exc)

    yield

    if app.state.index_task is not None:
        app.state.index_task.cancel()
        with suppress(asyncio.CancelledError):
            await app.state.index_task
    db_manager.close()


app = FastAPI(
    title="OfferGuard AI API",
    version="0.2.0",
    description=(
        "OfferGuard AI REST API with HttpOnly server-validated sessions, CSRF protection, "
        "and strict namespace isolation between Registered Mode and Demo Mode."
    ),
    lifespan=lifespan,
)


@app.middleware("http")
async def limit_request_size(request: Request, call_next):
    max_bytes = get_settings().max_request_bytes
    content_length = request.headers.get("content-length")
    if content_length:
        try:
            if int(content_length) > max_bytes:
                return JSONResponse(status_code=413, content={"detail": "Request body too large."})
        except ValueError:
            return JSONResponse(status_code=400, content={"detail": "Invalid Content-Length header."})
    if request.method in ("POST", "PUT", "PATCH"):
        body = await request.body()
        if len(body) > max_bytes:
            return JSONResponse(status_code=413, content={"detail": "Request body too large."})
    return await call_next(request)


@app.exception_handler(StorageError)
async def storage_error_handler(_request: Request, exc: StorageError) -> JSONResponse:
    logger.error("Storage failure: %s", exc)
    return JSONResponse(
        status_code=503,
        content={"detail": "Database persistence failed; operation was not saved."},
    )


app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=settings.cors_origins,
    allow_methods=["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "X-CSRF-Token", "X-Demo-Role"],
)

app.include_router(health.router)
app.include_router(auth.router)
app.include_router(offers.router)
app.include_router(verification.router)
app.include_router(sharing.router)
app.include_router(reports.router)
app.include_router(reviewer.router)
app.include_router(activity.router)
