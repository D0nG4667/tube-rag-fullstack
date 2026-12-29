import logging
import sys
from contextlib import asynccontextmanager

import sentry_sdk
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1.chat import router as chat_router
from app.api.v1.ingest import router as ingest_router
from app.api.v1.notebook import router as notebook_router
from app.api.v1.webhook import router as webhook_router
from app.core.config import settings
from app.core.database import (
    close_db_connection,
    start_default_videos_ingestion,
    verify_db_connection,
)

logger = logging.getLogger("uvicorn.error")

_SENSITIVE_HEADERS = {
    "x-gemini-api-key",
    "authorization",
    "cookie",
    "set-cookie",
    "upstash-signature",
}
_SENSITIVE_KEYS = {"gemini_api_key", "x-gemini-api-key", "api_key"}


def _scrub_sentry_event(event: dict, hint: dict) -> dict:
    """Strip sensitive headers and API keys before transmitting events to Sentry."""
    request = event.get("request")
    if isinstance(request, dict):
        headers = request.get("headers")
        if isinstance(headers, dict):
            for key in list(headers.keys()):
                if key.lower() in _SENSITIVE_HEADERS:
                    headers[key] = "[Filtered]"
        data = request.get("data")
        if isinstance(data, dict):
            for key in list(data.keys()):
                if key.lower() in _SENSITIVE_KEYS:
                    data[key] = "[Filtered]"

    breadcrumbs = event.get("breadcrumbs")
    if isinstance(breadcrumbs, dict):
        for crumb in breadcrumbs.get("values", []):
            crumb_data = crumb.get("data") if isinstance(crumb, dict) else None
            if isinstance(crumb_data, dict):
                for key in list(crumb_data.keys()):
                    if (
                        key.lower() in _SENSITIVE_KEYS
                        or key.lower() in _SENSITIVE_HEADERS
                    ):
                        crumb_data[key] = "[Filtered]"
    return event


if (
    settings.SENTRY_DSN
    and "pytest" not in sys.modules
    and settings.ENVIRONMENT != "test"
):
    sentry_sdk.init(
        dsn=settings.SENTRY_DSN,
        traces_sample_rate=0.1 if settings.ENVIRONMENT != "local" else 0.0,
        send_default_pii=False,
        before_send=_scrub_sentry_event,
    )


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Run database migrations on boot (idempotent operations)
    from scripts.run_migrations import run as run_migrations

    try:
        run_migrations()
        logger.info("FastAPI startup: Database migrations executed successfully.")
    except Exception as e:
        logger.error(f"FastAPI startup: Database migrations failed: {e}", exc_info=True)

    # Startup validation of core APIs
    db_ok = await verify_db_connection()
    if not db_ok:
        logger.warning("FastAPI startup: Database connection check failed.")
    else:
        start_default_videos_ingestion()

    yield
    # Cleanup handlers go here
    logger.info("FastAPI shutdown: Cleaning up application lifecycle resources.")
    close_db_connection()


app = FastAPI(title="TubeRAG Backend", lifespan=lifespan)

# Add CORS Middleware to enable frontend connection
allow_origins = settings.allow_origins_list
allow_credentials = True

# Wildcard origin is incompatible with credentials in the CORS spec.
# Disable credentials dynamically if "*" is configured to avoid Starlette assertion errors.
if "*" in allow_origins or (len(allow_origins) == 1 and allow_origins[0] == "*"):
    allow_credentials = False

app.add_middleware(
    CORSMiddleware,
    allow_origins=allow_origins,
    allow_credentials=allow_credentials,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(ingest_router)
app.include_router(webhook_router)
app.include_router(chat_router)
app.include_router(notebook_router)
