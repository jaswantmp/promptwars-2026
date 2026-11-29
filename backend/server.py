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
from routers import activity, health, offers, reports, reviewer, sharing, verification

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
)
logger = logging.getLogger(__name__)

settings = get_settings()


@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.db_manager = db_manager
    if db_manager.db is not None:
        app.state.repo = MongoRepository(db_manager.db)
        app.state.index_task = asyncio.create_task(db_manager.ensure_indexes())
    else:
        app.state.repo = InMemoryRepository(seed=True)
        app.state.index_task = None

    yield

    if app.state.index_task is not None:
        app.state.index_task.cancel()
        with suppress(asyncio.CancelledError):
            await app.state.index_task
    db_manager.close()


app = FastAPI(
    title="OfferGuard AI API",
    version="0.1.0",
    description=(
        "Hackathon backend for OfferGuard AI. Preserves two independent signals "
        "(Issuer Status and AI Risk), deterministic document checks, consent-gated "
        "sharing, fraud reporting, and append-only audit logging. "
        "Auth uses a demo header boundary (X-Demo-Role) and is NOT production auth."
    ),
    lifespan=lifespan,
)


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
    allow_headers=["*"],
)

app.include_router(health.router)
app.include_router(offers.router)
app.include_router(verification.router)
app.include_router(sharing.router)
app.include_router(reports.router)
app.include_router(reviewer.router)
app.include_router(activity.router)
