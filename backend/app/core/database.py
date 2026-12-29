import json
import logging
import re
import sys
import urllib.request
from typing import Any

import anyio
from supabase import Client as SupabaseClient
from supabase import create_client

from app.core.config import settings

logger = logging.getLogger("uvicorn.error")

# Single global reusable Supabase client instance
_supabase_client: SupabaseClient | None = None


def get_supabase_client() -> SupabaseClient:
    """Return the singleton Supabase client instance, initializing it if necessary."""
    global _supabase_client
    if _supabase_client is None:
        if not settings.SUPABASE_URL or not settings.SUPABASE_KEY:
            raise ValueError(
                "SUPABASE_URL and SUPABASE_KEY must be configured in environment settings"
            )
        _supabase_client = create_client(settings.SUPABASE_URL, settings.SUPABASE_KEY)
    return _supabase_client


def get_supabase() -> SupabaseClient | None:
    """Safely retrieve the singleton Supabase client, returning None if unconfigured."""
    try:
        return get_supabase_client()
    except Exception:
        return None


def get_youtube_metadata(youtube_id: str) -> dict[str, Any]:
    """Fetch title, channel name, thumbnail URL, and duration for a YouTube video.

    Returns deterministic fallback metadata under pytest to keep unit tests offline.
    """
    metadata: dict[str, Any] = {
        "title": f"YouTube Video {youtube_id}",
        "channel_name": None,
        "duration": None,
        "thumbnail_url": f"https://img.youtube.com/vi/{youtube_id}/hqdefault.jpg",
    }

    if "pytest" in sys.modules:
        return metadata

    try:
        oembed_url = (
            f"https://www.youtube.com/oembed?"
            f"url=https://www.youtube.com/watch?v={youtube_id}&format=json"
        )
        req = urllib.request.Request(oembed_url, headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(req, timeout=5) as response:
            data = json.loads(response.read().decode("utf-8"))
            if data.get("title"):
                metadata["title"] = data["title"]
            if data.get("author_name"):
                metadata["channel_name"] = data["author_name"]
            if data.get("thumbnail_url"):
                metadata["thumbnail_url"] = data["thumbnail_url"]
    except Exception as exc:
        logger.warning(
            "Failed to fetch YouTube oEmbed metadata for %s: %s", youtube_id, exc
        )

    try:
        watch_url = f"https://www.youtube.com/watch?v={youtube_id}"
        req = urllib.request.Request(watch_url, headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(req, timeout=5) as response:
            html = response.read().decode("utf-8", errors="ignore")
            if metadata["title"] == f"YouTube Video {youtube_id}":
                title_match = re.search(r"<title>(.*?)</title>", html)
                if title_match:
                    metadata["title"] = (
                        title_match.group(1).replace(" - YouTube", "").strip()
                    )
            duration_match = re.search(r'"lengthSeconds":"(\d+)"', html)
            if duration_match:
                metadata["duration"] = float(duration_match.group(1))
    except Exception as exc:
        logger.warning(
            "Failed to fetch YouTube duration metadata for %s: %s", youtube_id, exc
        )

    return metadata


def get_youtube_title(youtube_id: str) -> str:
    """Convenience wrapper returning just the video title."""
    return str(get_youtube_metadata(youtube_id)["title"])


def _ping_supabase() -> int | None:
    client = get_supabase_client()
    res = client.table("videos").select("count", count="exact").limit(1).execute()
    return res.count


async def verify_db_connection() -> bool:
    """Perform a lightweight, non-blocking Supabase connectivity check on boot."""
    try:
        count = await anyio.to_thread.run_sync(_ping_supabase)
        logger.info("Database connection verified. Ingested video count: %s", count)
        return True
    except Exception as exc:
        logger.error("CRITICAL: Database connection verification failed: %s", exc)
        return False


def close_db_connection() -> None:
    """Clean up database client singleton upon shutdown."""
    global _supabase_client
    if _supabase_client is not None:
        logger.info("Cleaning up Supabase database client session singleton.")
        _supabase_client = None
