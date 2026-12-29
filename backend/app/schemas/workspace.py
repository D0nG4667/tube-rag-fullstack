import uuid

from pydantic import BaseModel, Field


class WorkspaceCreateRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=255)


class WorkspaceAddVideoRequest(BaseModel):
    video_id: uuid.UUID


class WorkspaceResponse(BaseModel):
    id: str
    name: str
    video_ids: list[str] = Field(default_factory=list)
    created_at: str | None = None


class WorkspaceListResponse(BaseModel):
    workspaces: list[WorkspaceResponse]


class WorkspaceStatusResponse(BaseModel):
    status: str
    message: str
