import logging
import sys
from urllib.parse import urlparse

from fastapi import BackgroundTasks, Request
from supabase import Client as SupabaseClient

from app.core.config import Settings

# Standard Logging setup
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
    stream=sys.stdout,
)
logger = logging.getLogger("tuberag")

_LOOPBACK_HOSTS = {"localhost", "127.0.0.1", "::1"}


def resolve_backend_url(request: Request, settings: Settings) -> str:
    """
    Resolves the trusted backend base URL without trusting spoofable forwarding headers.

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
    step: str,
    offset: float,
    db: SupabaseClient,
    settings: Settings,
    background_tasks: BackgroundTasks | None,
    backend_url: str,
    gemini_api_key: str | None,
) -> None:
    """
    Routes the ingestion task to QStash in production or Local BackgroundTasks in development.
    """
    if settings.ENVIRONMENT == "local" and "pytest" not in sys.modules:
        if background_tasks:
            from app.api.v1.webhook import process_video_task

            background_tasks.add_task(
                process_video_task,
                video_id=video_id,
                step=step,
                offset=offset,
                db=db,
                settings=settings,
                background_tasks=background_tasks,
                backend_url=backend_url,
                gemini_api_key=gemini_api_key,
            )
    elif settings.QSTASH_TOKEN:
        from qstash import QStash

        q_client = QStash(token=settings.QSTASH_TOKEN)
        q_client.message.publish_json(
            url=f"{backend_url}/api/v1/internal/process-video",
            body={
                "video_id": video_id,
                "step": step,
                "offset": offset,
                "gemini_api_key": gemini_api_key,
            },
        )
