from typing import Literal

from pydantic import BaseModel, Field


class IngestRequest(BaseModel):
    url: str
    workspace_id: str | None = None


class IngestResponse(BaseModel):
    video_id: str
    status: str


class ManualIngestRequest(BaseModel):
    video_id: str
    transcript_text: str = Field(..., min_length=1)
    workspace_id: str | None = None


class ManualIngestResponse(BaseModel):
    status: str


class DeleteVideoResponse(BaseModel):
    status: str
    message: str


class ProcessVideoWebhookRequest(BaseModel):
    video_id: str
    step: Literal["transcribe", "extract_frames"]
    offset: float = 0.0
    gemini_api_key: str | None = None
    workspace_id: str | None = None


class WebhookStatusResponse(BaseModel):
    status: str
