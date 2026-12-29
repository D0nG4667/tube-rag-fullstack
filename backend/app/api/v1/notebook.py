import io

from fastapi import APIRouter, Depends, Header, HTTPException
from fastapi.responses import StreamingResponse
from supabase import Client as SupabaseClient

from app.core.config import Settings, get_settings
from app.core.database import get_supabase
from app.core.exceptions import is_gemini_quota_error
from app.schemas import (
    MindmapSchema,
    NotebookRequest,
    NotesResponse,
    OutlineResponse,
    PodcastAudioRequest,
    PodcastScript,
)
from app.services.notebook_service import (
    fetch_video_transcript,
    generate_gemini_structured,
    generate_gemini_text,
    is_test_or_mock_key,
    resolve_gemini_key,
    synthesize_podcast_audio,
)
from app.services.prompts import (
    MINDMAP_SYSTEM_INSTRUCTION,
    MINDMAP_USER_TEMPLATE,
    NOTES_SYSTEM_INSTRUCTION,
    NOTES_USER_TEMPLATE,
    OUTLINE_SYSTEM_INSTRUCTION,
    OUTLINE_USER_TEMPLATE,
    PODCAST_SYSTEM_INSTRUCTION,
    PODCAST_USER_TEMPLATE,
)

router = APIRouter()


@router.post("/api/v1/notebook/outline", response_model=OutlineResponse)
def generate_outline(
    req: NotebookRequest,
    x_gemini_api_key: str | None = Header(None),
    db: SupabaseClient | None = Depends(get_supabase),
    settings: Settings = Depends(get_settings),
):
    if db is None:
        raise HTTPException(status_code=500, detail="Database client is not configured")

    effective_key = resolve_gemini_key(x_gemini_api_key, settings)
    full_transcript = fetch_video_transcript(db, req.video_id)

    if is_test_or_mock_key(effective_key):
        return OutlineResponse(
            outline=(
                "# Mock Presentation Outline\n\n"
                "## Chapter 1: Introduction [0s]\n"
                "- Welcome to the session and initial overview.\n"
                "- High-level goals and codebase walkthrough.\n\n"
                "## Chapter 2: Key Concepts [60s]\n"
                "- Core engineering principles covered.\n"
                "- Discussion of architectural bottlenecks."
            )
        )

    assert effective_key is not None
    outline = generate_gemini_text(
        prompt=OUTLINE_USER_TEMPLATE.format(full_transcript=full_transcript),
        system_instruction=OUTLINE_SYSTEM_INSTRUCTION,
        effective_key=effective_key,
        error_label="outline",
    )
    return OutlineResponse(outline=outline)


@router.post("/api/v1/notebook/podcast", response_model=PodcastScript)
def generate_podcast(
    req: NotebookRequest,
    x_gemini_api_key: str | None = Header(None),
    db: SupabaseClient | None = Depends(get_supabase),
    settings: Settings = Depends(get_settings),
):
    if db is None:
        raise HTTPException(status_code=500, detail="Database client is not configured")

    effective_key = resolve_gemini_key(x_gemini_api_key, settings)
    full_transcript = fetch_video_transcript(db, req.video_id)

    if is_test_or_mock_key(effective_key):
        return PodcastScript.model_validate(
            {
                "script": [
                    {
                        "host": "Rachel",
                        "text": "[cheerfully] Welcome back to another StudyStudio deep dive! Today we're unpacking some fascinating concepts from this lecture.",
                    },
                    {
                        "host": "Liam",
                        "text": "[nodding] Yeah, it's a really interesting session. We're going to break down the main variables, architectural patterns, and why they matter in a real-world system.",
                    },
                    {
                        "host": "Rachel",
                        "text": "[leaning in] Can't wait! Let's get right into the first major takeaway.",
                    },
                ]
            }
        )

    assert effective_key is not None
    return generate_gemini_structured(
        prompt=PODCAST_USER_TEMPLATE.format(full_transcript=full_transcript),
        system_instruction=PODCAST_SYSTEM_INSTRUCTION,
        response_schema=PodcastScript,
        effective_key=effective_key,
        error_label="podcast",
    )


@router.post("/api/v1/notebook/mindmap", response_model=MindmapSchema)
def generate_mindmap(
    req: NotebookRequest,
    x_gemini_api_key: str | None = Header(None),
    db: SupabaseClient | None = Depends(get_supabase),
    settings: Settings = Depends(get_settings),
):
    if db is None:
        raise HTTPException(status_code=500, detail="Database client is not configured")

    effective_key = resolve_gemini_key(x_gemini_api_key, settings)
    full_transcript = fetch_video_transcript(db, req.video_id)

    if is_test_or_mock_key(effective_key):
        return MindmapSchema.model_validate(
            {
                "subject": "Mock Project Scope",
                "branches": [
                    {
                        "title": "Initialization",
                        "leaves": [
                            {
                                "text": "Project scaffold and workspace config",
                                "seconds": 0,
                            },
                            {"text": "Database setup and migrations", "seconds": 45},
                        ],
                    },
                    {
                        "title": "RAG Engine Integration",
                        "leaves": [
                            {
                                "text": "Transcription and text chunking",
                                "seconds": 120,
                            },
                            {"text": "Vector embeddings and search", "seconds": 240},
                        ],
                    },
                ],
            }
        )

    assert effective_key is not None
    return generate_gemini_structured(
        prompt=MINDMAP_USER_TEMPLATE.format(full_transcript=full_transcript),
        system_instruction=MINDMAP_SYSTEM_INSTRUCTION,
        response_schema=MindmapSchema,
        effective_key=effective_key,
        error_label="mindmap",
    )


@router.post("/api/v1/notebook/notes", response_model=NotesResponse)
def generate_notes(
    req: NotebookRequest,
    x_gemini_api_key: str | None = Header(None),
    db: SupabaseClient | None = Depends(get_supabase),
    settings: Settings = Depends(get_settings),
):
    if db is None:
        raise HTTPException(status_code=500, detail="Database client is not configured")

    effective_key = resolve_gemini_key(x_gemini_api_key, settings)
    full_transcript = fetch_video_transcript(db, req.video_id)

    if is_test_or_mock_key(effective_key):
        return NotesResponse(
            notes=(
                "- Introduction to StudyStudio overview: Discusses layout configurations and user interface split panels.\n"
                "- Advanced layout configurations: Explores left control drawer, dynamic sidebars, and custom resizer triggers.\n"
                "- Visual representations: Details on-screen WebGL floating nodes, canvas rendering, and dark mode toggles."
            )
        )

    assert effective_key is not None
    notes = generate_gemini_text(
        prompt=NOTES_USER_TEMPLATE.format(full_transcript=full_transcript),
        system_instruction=NOTES_SYSTEM_INSTRUCTION,
        effective_key=effective_key,
        error_label="notes",
    )
    return NotesResponse(notes=notes)


@router.post("/api/v1/notebook/podcast-audio")
def generate_podcast_audio(
    req: PodcastAudioRequest,
    x_gemini_api_key: str | None = Header(None),
    settings: Settings = Depends(get_settings),
):
    effective_key = resolve_gemini_key(x_gemini_api_key, settings)
    try:
        combined_wav = synthesize_podcast_audio(req.script, effective_key)
        return StreamingResponse(io.BytesIO(combined_wav), media_type="audio/wav")
    except HTTPException:
        raise
    except Exception as exc:
        if is_gemini_quota_error(exc):
            raise HTTPException(
                status_code=429, detail="GEMINI_API_KEY_REQUIRED"
            ) from exc
        raise HTTPException(
            status_code=500,
            detail="Failed to synthesize voice dialogue clip. Please verify model configuration and try again.",
        ) from exc
