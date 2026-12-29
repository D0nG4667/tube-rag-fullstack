from pydantic import BaseModel, Field


class ChatRequest(BaseModel):
    video_id: str | None = None
    workspace_id: str | None = None
    video_ids: list[str] | None = None
    message: str = Field(..., min_length=1)


class SourceChunkResponse(BaseModel):
    chunk_id: str
    content: str
    start_time: float
    end_time: float
    chunk_type: str
    image_url: str | None = None
    metadata: dict | None = None
    combined_score: float | None = None
    video_id: str | None = None
    video_title: str | None = None
    youtube_id: str | None = None


class ChatResponse(BaseModel):
    response: str
    sources: list[SourceChunkResponse] = Field(default_factory=list)
    research_queries: list[str] | None = None


class ResearchPlan(BaseModel):
    queries: list[str] = Field(..., min_length=1, max_length=4)
