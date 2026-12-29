"""Standalone CLI script for seeding default catalog videos and demo chunks.

Never imported or executed during FastAPI serverless worker startup.
Usage:
    uv run python -m scripts.seed_defaults
"""

import logging

from supabase import Client as SupabaseClient

from app.core.constants import DEFAULT_CATALOG_VIDEOS
from app.core.database import get_supabase_client, get_youtube_metadata

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
)
logger = logging.getLogger("tuberag.seed")


def seed_rick_astley_chunks(client: SupabaseClient) -> None:
    """Seed mock transcript chunks for the Rick Astley demo video if none exist."""
    vid_res = (
        client.table("videos").select("id").eq("youtube_id", "dQw4w9WgXcQ").execute()
    )
    if not vid_res.data:
        logger.warning(
            "Failed to seed mock chunks for Rick Astley: Video not found in database."
        )
        return

    video_id = vid_res.data[0]["id"]
    check = (
        client.table("video_chunks")
        .select("id")
        .eq("video_id", video_id)
        .limit(1)
        .execute()
    )
    if check.data:
        logger.info("Mock chunks already exist for Rick Astley demo video.")
        return

    mock_chunks = [
        {
            "video_id": video_id,
            "content": (
                "We're no strangers to love. You know the rules and so do I. "
                "A full commitment's what I'm thinking of. You wouldn't get this from any other guy."
            ),
            "embedding": [0.01] * 768,
            "start_time": 0.0,
            "end_time": 18.0,
            "chunk_type": "transcript",
            "metadata": {
                "video_id": video_id,
                "workspace_id": None,
                "channel_name": "Rick Astley",
                "start_time": 0.0,
                "end_time": 18.0,
            },
        },
        {
            "video_id": video_id,
            "content": (
                "Never gonna give you up, never gonna let you down. Never gonna run around "
                "and desert you. Never gonna make you cry, never gonna say goodbye. "
                "Never gonna tell a lie and hurt you."
            ),
            "embedding": [0.02] * 768,
            "start_time": 18.0,
            "end_time": 35.0,
            "chunk_type": "transcript",
            "metadata": {
                "video_id": video_id,
                "workspace_id": None,
                "channel_name": "Rick Astley",
                "start_time": 18.0,
                "end_time": 35.0,
            },
        },
    ]
    client.table("video_chunks").insert(mock_chunks).execute()
    logger.info("Successfully seeded mock chunks for Rick Astley.")


def seed_default_videos(client: SupabaseClient | None = None) -> None:
    """Idempotently seed default catalog videos and demo chunks."""
    db = client or get_supabase_client()
    for base_vid in DEFAULT_CATALOG_VIDEOS:
        vid = dict(base_vid)
        meta = get_youtube_metadata(vid["youtube_id"])
        if meta.get("title"):
            vid["title"] = meta["title"]
        if meta.get("channel_name"):
            vid["channel_name"] = meta["channel_name"]
        if meta.get("duration") is not None:
            vid["duration"] = meta["duration"]
        if meta.get("thumbnail_url"):
            vid["thumbnail_url"] = meta["thumbnail_url"]

        existing = (
            db.table("videos")
            .select("id")
            .eq("youtube_id", vid["youtube_id"])
            .execute()
        )
        if not existing.data:
            db.table("videos").insert(vid).execute()
            logger.info("Seeded default video: %s", vid["youtube_id"])
        else:
            video_id = existing.data[0]["id"]
            update_payload = {
                k: v
                for k, v in vid.items()
                if k in ("title", "channel_name", "duration", "thumbnail_url")
            }
            db.table("videos").update(update_payload).eq("id", video_id).execute()
            logger.info("Updated metadata for default video: %s", vid["youtube_id"])

    seed_rick_astley_chunks(db)


if __name__ == "__main__":
    seed_default_videos()
