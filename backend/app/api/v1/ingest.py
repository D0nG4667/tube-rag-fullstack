import re
import uuid

from fastapi import APIRouter, Depends, Header, HTTPException, Request
from supabase import Client as SupabaseClient

from app.core.config import Settings, get_settings
from app.core.constants import (
    CHUNK_INSERT_BATCH_SIZE,
    DEFAULT_CATALOG_UUIDS,
    DEFAULT_CATALOG_YOUTUBE_IDS,
    MAX_WORKSPACE_VIDEOS,
    SYSTEM_USER_ID,
)
from app.core.database import get_supabase, get_youtube_metadata
from app.core.helpers import dispatch_ingest_task, resolve_backend_url
from app.schemas import (
    DeleteVideoResponse,
    IngestRequest,
    IngestResponse,
    ManualIngestRequest,
    ManualIngestResponse,
)
from app.services.transcription import (
    get_embedding,
    parse_manual_transcript,
    time_aware_chunker,
)

router = APIRouter()


def extract_youtube_id(url: str) -> str:
    pattern = (
        r"(?:v=|\/embed\/|\/10\/|\/vi\/|youtu\.be\/|\/v\/|\/e\/|watch\?v=)([^#\&\?]*)"
    )
    match = re.search(pattern, url)
    if match and len(match.group(1)) == 11:
        return match.group(1)
    raise ValueError("Invalid YouTube URL")


def _insert_chunks_in_batches(db: SupabaseClient, rows: list[dict]) -> None:
    for start_idx in range(0, len(rows), CHUNK_INSERT_BATCH_SIZE):
        batch = rows[start_idx : start_idx + CHUNK_INSERT_BATCH_SIZE]
        db.table("video_chunks").insert(batch).execute()


def _attach_video_to_workspace(
    db: SupabaseClient, workspace_id: str, video_id: str
) -> None:
    try:
        uuid.UUID(workspace_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="Invalid workspace_id") from exc

    ws_res = db.table("playlists").select("id").eq("id", workspace_id).execute()
    if not ws_res.data:
        raise HTTPException(status_code=404, detail="Workspace not found")

    existing = (
        db.table("playlist_videos")
        .select("video_id")
        .eq("playlist_id", workspace_id)
        .execute()
    )
    current_ids = [row["video_id"] for row in (existing.data or [])]
    if video_id in current_ids:
        return
    if len(current_ids) >= MAX_WORKSPACE_VIDEOS:
        raise HTTPException(
            status_code=400,
            detail=f"Workspace cannot contain more than {MAX_WORKSPACE_VIDEOS} videos",
        )
    db.table("playlist_videos").insert(
        {"playlist_id": workspace_id, "video_id": video_id}
    ).execute()


@router.post("/api/v1/ingest", status_code=202, response_model=IngestResponse)
def ingest_video(
    req: IngestRequest,
    request: Request,
    x_gemini_api_key: str | None = Header(None),
    db: SupabaseClient | None = Depends(get_supabase),
    settings: Settings = Depends(get_settings),
):
    try:
        yt_id = extract_youtube_id(req.url)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    if db is None:
        raise HTTPException(status_code=500, detail="Database client is not configured")

    meta = get_youtube_metadata(yt_id)
    res = db.table("videos").select("*").eq("youtube_id", yt_id).execute()

    if res.data:
        video = res.data[0]
        # Clear stale chunks and reset status on re-ingest to avoid duplicates
        db.table("video_chunks").delete().eq("video_id", video["id"]).execute()
        update_fields: dict[str, object] = {
            "status": "pending",
            "current_offset": 0.0,
            "error_message": None,
        }
        if not video.get("channel_name") and meta.get("channel_name"):
            update_fields["channel_name"] = meta["channel_name"]
        if not video.get("duration") and meta.get("duration") is not None:
            update_fields["duration"] = meta["duration"]
        if not video.get("thumbnail_url") and meta.get("thumbnail_url"):
            update_fields["thumbnail_url"] = meta["thumbnail_url"]
        db.table("videos").update(update_fields).eq("id", video["id"]).execute()
        video = {**video, **update_fields}
    else:
        video_data = {
            "youtube_id": yt_id,
            "title": meta["title"],
            "channel_name": meta["channel_name"],
            "duration": meta["duration"],
            "thumbnail_url": meta["thumbnail_url"],
            "status": "pending",
            "current_offset": 0.0,
            "user_id": SYSTEM_USER_ID,
        }
        ins_res = db.table("videos").insert(video_data).execute()
        video = ins_res.data[0]

    if req.workspace_id:
        _attach_video_to_workspace(db, req.workspace_id, video["id"])

    backend_url = resolve_backend_url(request, settings)
    dispatch_ingest_task(
        video_id=video["id"],
        step="transcribe",
        offset=0.0,
        settings=settings,
        backend_url=backend_url,
        gemini_api_key=x_gemini_api_key,
        workspace_id=req.workspace_id,
    )
    return IngestResponse(video_id=video["id"], status=video["status"])


@router.delete("/api/v1/videos/{video_id}", response_model=DeleteVideoResponse)
def delete_video(
    video_id: uuid.UUID,
    db: SupabaseClient | None = Depends(get_supabase),
):
    if db is None:
        raise HTTPException(status_code=500, detail="Database client is not configured")

    video_id_str = str(video_id)

    if video_id_str in DEFAULT_CATALOG_UUIDS:
        raise HTTPException(
            status_code=400, detail="Default catalog videos cannot be deleted."
        )

    video_res = (
        db.table("videos").select("id, youtube_id").eq("id", video_id_str).execute()
    )
    if not video_res.data:
        raise HTTPException(status_code=404, detail="Video not found")

    if video_res.data[0].get("youtube_id") in DEFAULT_CATALOG_YOUTUBE_IDS:
        raise HTTPException(
            status_code=400, detail="Default catalog videos cannot be deleted."
        )

    db.table("videos").delete().eq("id", video_id_str).execute()
    return DeleteVideoResponse(
        status="success",
        message=f"Video {video_id_str} deleted successfully",
    )


@router.post("/api/v1/ingest/manual", response_model=ManualIngestResponse)
def ingest_manual_transcript(
    req: ManualIngestRequest,
    request: Request,
    db: SupabaseClient | None = Depends(get_supabase),
    settings: Settings = Depends(get_settings),
    x_gemini_api_key: str | None = Header(None),
):
    if db is None:
        raise HTTPException(status_code=500, detail="Database client is not configured")

    res = db.table("videos").select("*").eq("id", req.video_id).execute()
    if not res.data:
        raise HTTPException(status_code=404, detail="Video record not found")
    video = res.data[0]

    db.table("video_chunks").delete().eq("video_id", req.video_id).execute()

    parsed_items = parse_manual_transcript(
        req.transcript_text, duration=video.get("duration") or 0.0
    )
    if not parsed_items:
        raise HTTPException(
            status_code=400, detail="Could not parse any content from transcript text"
        )

    chunks = time_aware_chunker(parsed_items)
    channel_name = video.get("channel_name")
    rows = [
        {
            "video_id": req.video_id,
            "content": ch["content"],
            "embedding": get_embedding(ch["content"], api_key=x_gemini_api_key),
            "start_time": ch["start_time"],
            "end_time": ch["end_time"],
            "chunk_type": "transcript",
            "metadata": {
                "video_id": req.video_id,
                "workspace_id": req.workspace_id,
                "channel_name": channel_name,
                "start_time": ch["start_time"],
                "end_time": ch["end_time"],
            },
        }
        for ch in chunks
    ]
    _insert_chunks_in_batches(db, rows)

    db.table("videos").update(
        {"status": "processing_frames", "current_offset": 0.0}
    ).eq("id", req.video_id).execute()

    backend_url = resolve_backend_url(request, settings)
    dispatch_ingest_task(
        video_id=req.video_id,
        step="extract_frames",
        offset=0.0,
        settings=settings,
        backend_url=backend_url,
        gemini_api_key=x_gemini_api_key,
        workspace_id=req.workspace_id,
    )

    return ManualIngestResponse(status="ok")
