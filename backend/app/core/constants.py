"""Shared domain constants for TubeRAG backend."""

from typing import Final

SYSTEM_USER_ID: Final[str] = "00000000-0000-0000-0000-000000000000"
MAX_WORKSPACE_VIDEOS: Final[int] = 10
CHUNK_INSERT_BATCH_SIZE: Final[int] = 50
MAX_TRANSCRIPT_CHARS: Final[int] = 80_000

DEFAULT_CATALOG_VIDEOS: Final[list[dict[str, str]]] = [
    {
        "id": "00000000-0000-0000-0000-000000000001",
        "youtube_id": "-9bo8HlSxwQ",
        "title": "CS50x 2026 - Artificial Intelligence",
        "status": "pending",
        "user_id": SYSTEM_USER_ID,
    },
    {
        "id": "00000000-0000-0000-0000-000000000002",
        "youtube_id": "dQw4w9WgXcQ",
        "title": "Rick Astley - Never Gonna Give You Up (Official Music Video)",
        "status": "completed",
        "user_id": SYSTEM_USER_ID,
    },
]

DEFAULT_CATALOG_UUIDS: Final[frozenset[str]] = frozenset(
    vid["id"] for vid in DEFAULT_CATALOG_VIDEOS
)
DEFAULT_CATALOG_YOUTUBE_IDS: Final[frozenset[str]] = frozenset(
    vid["youtube_id"] for vid in DEFAULT_CATALOG_VIDEOS
)
