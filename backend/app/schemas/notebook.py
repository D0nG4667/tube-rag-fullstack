from pydantic import BaseModel, Field


class NotebookRequest(BaseModel):
    video_id: str


class OutlineResponse(BaseModel):
    outline: str


class NotesResponse(BaseModel):
    notes: str


# Pydantic schemas for structured Gemini outputs


class DialogueTurn(BaseModel):
    host: str  # "Rachel" or "Liam"
    text: str


class PodcastScript(BaseModel):
    script: list[DialogueTurn]


class MindmapLeaf(BaseModel):
    text: str
    seconds: int


class MindmapBranch(BaseModel):
    title: str
    leaves: list[MindmapLeaf]


class MindmapSchema(BaseModel):
    subject: str
    branches: list[MindmapBranch]


class PodcastAudioRequest(BaseModel):
    script: list[DialogueTurn] = Field(..., min_length=1, max_length=12)
