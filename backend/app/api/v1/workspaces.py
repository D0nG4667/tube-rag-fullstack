import uuid

from fastapi import APIRouter, Depends, HTTPException
from supabase import Client as SupabaseClient

from app.core.constants import MAX_WORKSPACE_VIDEOS, SYSTEM_USER_ID
from app.core.database import get_supabase
from app.schemas.workspace import (
    WorkspaceAddVideoRequest,
    WorkspaceCreateRequest,
    WorkspaceListResponse,
    WorkspaceResponse,
    WorkspaceStatusResponse,
)

router = APIRouter()


@router.get("/api/v1/workspaces", response_model=WorkspaceListResponse)
def list_workspaces(
    db: SupabaseClient | None = Depends(get_supabase),
):
    if db is None:
        raise HTTPException(status_code=500, detail="Database client is not configured")

    playlists_res = (
        db.table("playlists")
        .select("id, name, created_at")
        .order("created_at", desc=True)
        .execute()
    )
    joins_res = db.table("playlist_videos").select("playlist_id, video_id").execute()

    videos_by_playlist: dict[str, list[str]] = {}
    for row in joins_res.data or []:
        videos_by_playlist.setdefault(row["playlist_id"], []).append(row["video_id"])

    workspaces = [
        WorkspaceResponse(
            id=row["id"],
            name=row["name"],
            video_ids=videos_by_playlist.get(row["id"], []),
            created_at=row.get("created_at"),
        )
        for row in (playlists_res.data or [])
    ]
    return WorkspaceListResponse(workspaces=workspaces)


@router.post("/api/v1/workspaces", status_code=201, response_model=WorkspaceResponse)
def create_workspace(
    req: WorkspaceCreateRequest,
    db: SupabaseClient | None = Depends(get_supabase),
):
    if db is None:
        raise HTTPException(status_code=500, detail="Database client is not configured")

    name = req.name.strip()
    if not name:
        raise HTTPException(status_code=400, detail="Workspace name cannot be empty")

    res = (
        db.table("playlists")
        .insert({"user_id": SYSTEM_USER_ID, "name": name})
        .execute()
    )
    created = res.data[0]
    return WorkspaceResponse(
        id=created["id"],
        name=created["name"],
        video_ids=[],
        created_at=created.get("created_at"),
    )


@router.post(
    "/api/v1/workspaces/{workspace_id}/videos",
    response_model=WorkspaceStatusResponse,
)
def add_video_to_workspace(
    workspace_id: uuid.UUID,
    req: WorkspaceAddVideoRequest,
    db: SupabaseClient | None = Depends(get_supabase),
):
    if db is None:
        raise HTTPException(status_code=500, detail="Database client is not configured")

    ws_id = str(workspace_id)
    vid_id = str(req.video_id)

    ws_res = db.table("playlists").select("id").eq("id", ws_id).execute()
    if not ws_res.data:
        raise HTTPException(status_code=404, detail="Workspace not found")

    vid_res = db.table("videos").select("id").eq("id", vid_id).execute()
    if not vid_res.data:
        raise HTTPException(status_code=404, detail="Video not found")

    current_res = (
        db.table("playlist_videos")
        .select("video_id")
        .eq("playlist_id", ws_id)
        .execute()
    )
    current_video_ids = [row["video_id"] for row in (current_res.data or [])]
    if vid_id in current_video_ids:
        return WorkspaceStatusResponse(
            status="ok",
            message="Video is already in this workspace",
        )

    if len(current_video_ids) >= MAX_WORKSPACE_VIDEOS:
        raise HTTPException(
            status_code=400,
            detail=f"Workspace cannot contain more than {MAX_WORKSPACE_VIDEOS} videos",
        )

    db.table("playlist_videos").insert(
        {"playlist_id": ws_id, "video_id": vid_id}
    ).execute()
    return WorkspaceStatusResponse(
        status="ok",
        message="Video added to workspace",
    )


@router.delete(
    "/api/v1/workspaces/{workspace_id}/videos/{video_id}",
    response_model=WorkspaceStatusResponse,
)
def remove_video_from_workspace(
    workspace_id: uuid.UUID,
    video_id: uuid.UUID,
    db: SupabaseClient | None = Depends(get_supabase),
):
    if db is None:
        raise HTTPException(status_code=500, detail="Database client is not configured")

    (
        db.table("playlist_videos")
        .delete()
        .eq("playlist_id", str(workspace_id))
        .eq("video_id", str(video_id))
        .execute()
    )
    return WorkspaceStatusResponse(
        status="ok",
        message="Video removed from workspace",
    )


@router.delete(
    "/api/v1/workspaces/{workspace_id}",
    response_model=WorkspaceStatusResponse,
)
def delete_workspace(
    workspace_id: uuid.UUID,
    db: SupabaseClient | None = Depends(get_supabase),
):
    if db is None:
        raise HTTPException(status_code=500, detail="Database client is not configured")

    ws_id = str(workspace_id)
    ws_res = db.table("playlists").select("id").eq("id", ws_id).execute()
    if not ws_res.data:
        raise HTTPException(status_code=404, detail="Workspace not found")

    db.table("playlists").delete().eq("id", ws_id).execute()
    return WorkspaceStatusResponse(
        status="ok",
        message=f"Workspace {ws_id} deleted successfully",
    )
