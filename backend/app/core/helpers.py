import logging
import sys
from typing import Literal
from urllib.parse import urlparse

from fastapi import HTTPException, Request

from app.core.config import Settings

# Standard Logging setup
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
    stream=sys.stdout,
)
logger = logging.getLogger("tuberag")

_LOOPBACK_HOSTS = {"localhost", "127.0.0.1", "::1"}

IngestStep = Literal["transcribe", "extract_frames"]


def resolve_backend_url(request: Request, settings: Settings) -> str:
    """Resolve the trusted backend base URL without trusting spoofable forwarding headers.

    In non-local environments, BACKEND_URL must be explicitly configured to a valid
    non-loopback HTTP(S) URL to prevent webhook/SSRF redirection and API key exfiltration.
    """
    configured = (settings.BACKEND_URL or "").strip()
    if configured:
        parsed = urlparse(configured)
        if parsed.scheme in ("http", "https") and parsed.netloc:
            host = (parsed.hostname or "").lower()
            if settings.ENVIRONMENT == "local" or host not in _LOOPBACK_HOSTS:
                return configured.rstrip("/")

    if settings.ENVIRONMENT != "local":
        raise ValueError(
            "BACKEND_URL must be explicitly configured to a non-loopback URL in non-local environments"
        )

    base_host = (request.base_url.hostname or "").lower()
    if base_host in _LOOPBACK_HOSTS:
        return str(request.base_url).rstrip("/")

    raise ValueError(
        "Unable to resolve a trusted local BACKEND_URL; configure BACKEND_URL explicitly"
    )


def dispatch_ingest_task(
    video_id: str,
    step: IngestStep,
    offset: float,
    settings: Settings,
    backend_url: str,
    gemini_api_key: str | None = None,
    workspace_id: str | None = None,
) -> bool:
    """Publish an ingestion task exclusively via Upstash QStash (serverless compliant).

    Returns True when a QStash message was published, False when QSTASH_TOKEN is unset
    in local/test execution. Raises HTTP 503 when QSTASH_TOKEN is missing outside local/pytest.
    """
    if settings.QSTASH_TOKEN:
        from qstash import QStash

        client_kwargs: dict[str, str] = {"token": settings.QSTASH_TOKEN}
        if settings.QSTASH_URL:
            client_kwargs["base_url"] = settings.QSTASH_URL

        q_client = QStash(**client_kwargs)
        payload: dict[str, object] = {
            "video_id": video_id,
            "step": step,
            "offset": offset,
        }
        if workspace_id is not None:
            payload["workspace_id"] = workspace_id
        # Forward key only when explicitly provided by caller (avoid leaking server secret unnecessarily)
        if gemini_api_key:
            payload["gemini_api_key"] = gemini_api_key

        q_client.message.publish_json(
            url=f"{backend_url.rstrip('/')}/api/v1/internal/process-video",
            body=payload,
        )
        return True

    if "pytest" in sys.modules or settings.ENVIRONMENT == "local":
        logger.warning(
            "QSTASH_TOKEN is not configured; task for video_id=%s step=%s offset=%s was not enqueued.",
            video_id,
            step,
            offset,
        )
        return False

    raise HTTPException(
        status_code=503,
        detail="QSTASH_TOKEN is required to enqueue ingestion tasks",
    )
