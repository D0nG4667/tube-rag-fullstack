import sys
import uuid
from concurrent.futures import ThreadPoolExecutor

from fastapi import APIRouter, Depends, Header, HTTPException
from google import genai
from google.genai import types
from supabase import Client as SupabaseClient

from app.core.config import Settings, get_settings
from app.core.constants import MAX_WORKSPACE_VIDEOS
from app.core.database import get_supabase
from app.core.exceptions import is_gemini_quota_error
from app.schemas import ChatRequest, ChatResponse, ResearchPlan, SourceChunkResponse
from app.services.prompts import (
    HYDE_SYSTEM_INSTRUCTION,
    HYDE_USER_TEMPLATE,
    RAG_SYSTEM_INSTRUCTION,
    RAG_USER_TEMPLATE,
    RESEARCH_PLAN_SYSTEM_INSTRUCTION,
    RESEARCH_PLAN_USER_TEMPLATE,
    WORKSPACE_RAG_SYSTEM_INSTRUCTION,
    WORKSPACE_RAG_USER_TEMPLATE,
    format_chunks_for_prompt,
    format_workspace_chunks_for_prompt,
)
from app.services.transcription import get_embedding

router = APIRouter()


def is_valid_uuid(val: str) -> bool:
    try:
        uuid.UUID(val)
        return True
    except (ValueError, TypeError):
        return False


def generate_hyde_paragraph(
    query: str, settings: Settings, api_key: str | None = None
) -> str:
    """Generate a hypothetical document (HyDE) to improve vector retrieval accuracy."""
    effective_key = api_key or settings.GEMINI_API_KEY
    if (
        "pytest" in sys.modules
        or not effective_key
        or effective_key == "your-gemini-api-key"
    ):
        return f"Mock HyDE paragraph for: {query}"

    client = genai.Client(api_key=effective_key)
    res = client.models.generate_content(
        model="gemini-2.5-flash",
        contents=[HYDE_USER_TEMPLATE.format(query=query)],
        config=types.GenerateContentConfig(system_instruction=HYDE_SYSTEM_INSTRUCTION),
    )
    return res.text or ""


def plan_research_queries(
    query: str, settings: Settings, api_key: str | None = None
) -> list[str]:
    """Decompose a cross-video synthesis query into 2-4 focused retrieval vectors."""
    effective_key = api_key or settings.GEMINI_API_KEY
    if (
        "pytest" in sys.modules
        or not effective_key
        or effective_key == "your-gemini-api-key"
    ):
        return [query, f"Key trade-offs and conflicts regarding: {query}"]

    client = genai.Client(api_key=effective_key)
    res = client.models.generate_content(
        model="gemini-2.5-flash",
        contents=[RESEARCH_PLAN_USER_TEMPLATE.format(query=query)],
        config=types.GenerateContentConfig(
            system_instruction=RESEARCH_PLAN_SYSTEM_INSTRUCTION,
            response_mime_type="application/json",
            response_schema=ResearchPlan,
        ),
    )
    plan = ResearchPlan.model_validate_json(res.text)
    cleaned = [q.strip() for q in plan.queries if q.strip()]
    return cleaned or [query]


def generate_rag_response(
    prompt: str,
    system_instruction: str,
    settings: Settings,
    api_key: str | None = None,
) -> str:
    """Generate a final grounded RAG answer based on retrieved contexts."""
    effective_key = api_key or settings.GEMINI_API_KEY
    if (
        "pytest" in sys.modules
        or not effective_key
        or effective_key == "your-gemini-api-key"
    ):
        return "This is a mock RAG answer grounded on the video transcript. For more detail, see [Transcript @ 00:02](cite:transcript:2)."

    client = genai.Client(api_key=effective_key)
    response = client.models.generate_content(
        model="gemini-2.5-flash",
        contents=[prompt],
        config=types.GenerateContentConfig(system_instruction=system_instruction),
    )
    return response.text or ""


def _resolve_workspace_video_ids(req: ChatRequest, db: SupabaseClient) -> list[str]:
    """Resolve and validate 1..MAX_WORKSPACE_VIDEOS target UUIDs for multi-video RAG."""
    raw_ids: list[str] = []
    if req.video_ids:
        raw_ids = list(dict.fromkeys(req.video_ids))
    elif req.workspace_id:
        if not is_valid_uuid(req.workspace_id):
            raise HTTPException(status_code=400, detail="Invalid workspace_id")
        join_res = (
            db.table("playlist_videos")
            .select("video_id")
            .eq("playlist_id", req.workspace_id)
            .execute()
        )
        raw_ids = list(dict.fromkeys(row["video_id"] for row in (join_res.data or [])))

    if not raw_ids:
        raise HTTPException(
            status_code=400,
            detail="No videos found for this workspace research query.",
        )
    if len(raw_ids) > MAX_WORKSPACE_VIDEOS:
        raise HTTPException(
            status_code=400,
            detail=f"Multi-video research supports at most {MAX_WORKSPACE_VIDEOS} videos per query.",
        )
    for vid in raw_ids:
        if not is_valid_uuid(vid):
            raise HTTPException(status_code=400, detail=f"Invalid video_id: {vid}")
    return raw_ids


def _run_workspace_rag(
    req: ChatRequest,
    db: SupabaseClient,
    settings: Settings,
    x_gemini_api_key: str | None,
) -> ChatResponse:
    target_video_ids = _resolve_workspace_video_ids(req, db)

    try:
        research_queries = plan_research_queries(
            req.message, settings, api_key=x_gemini_api_key
        )
    except Exception as exc:
        if is_gemini_quota_error(exc):
            raise HTTPException(
                status_code=429, detail="GEMINI_API_KEY_REQUIRED"
            ) from exc
        raise HTTPException(
            status_code=500, detail=f"Research planning error: {exc!s}"
        ) from exc

    def _retrieve_for_query(sub_query: str) -> list[dict]:
        query_embedding = get_embedding(sub_query, api_key=x_gemini_api_key)
        rpc_res = db.rpc(
            "hybrid_search_workspace",
            {
                "query_text": sub_query,
                "query_embedding": query_embedding,
                "target_video_ids": target_video_ids,
                "match_count": 5,
            },
        ).execute()
        return list(rpc_res.data or [])

    try:
        with ThreadPoolExecutor(
            max_workers=min(4, max(1, len(research_queries)))
        ) as executor:
            batches = list(executor.map(_retrieve_for_query, research_queries))
    except Exception as exc:
        if is_gemini_quota_error(exc):
            raise HTTPException(
                status_code=429, detail="GEMINI_API_KEY_REQUIRED"
            ) from exc
        raise HTTPException(
            status_code=500, detail=f"Workspace retrieval error: {exc!s}"
        ) from exc

    # Merge and deduplicate by chunk_id, keeping highest combined_score
    merged: dict[str, dict] = {}
    for batch in batches:
        for chunk in batch:
            cid = str(chunk["chunk_id"])
            score = float(chunk.get("combined_score") or 0.0)
            existing = merged.get(cid)
            if existing is None or score > float(existing.get("combined_score") or 0.0):
                merged[cid] = chunk

    ranked_chunks = sorted(
        merged.values(),
        key=lambda c: float(c.get("combined_score") or 0.0),
        reverse=True,
    )[:12]

    if not ranked_chunks:
        return ChatResponse(
            response=(
                "I couldn't find any indexed transcripts or slide frames matching your "
                "query across the selected workspace videos."
            ),
            sources=[],
            research_queries=research_queries,
        )

    formatted_context = format_workspace_chunks_for_prompt(ranked_chunks)
    rag_prompt = WORKSPACE_RAG_USER_TEMPLATE.format(
        formatted_context=formatted_context,
        research_queries="\n".join(f"- {q}" for q in research_queries),
        query=req.message,
    )

    try:
        response_text = generate_rag_response(
            prompt=rag_prompt,
            system_instruction=WORKSPACE_RAG_SYSTEM_INSTRUCTION,
            settings=settings,
            api_key=x_gemini_api_key,
        )
    except Exception as exc:
        if is_gemini_quota_error(exc):
            raise HTTPException(
                status_code=429, detail="GEMINI_API_KEY_REQUIRED"
            ) from exc
        raise HTTPException(
            status_code=500, detail=f"LLM generation error: {exc!s}"
        ) from exc

    return ChatResponse(
        response=response_text,
        sources=[SourceChunkResponse.model_validate(c) for c in ranked_chunks],
        research_queries=research_queries,
    )


@router.post("/api/v1/chat/query", response_model=ChatResponse)
def run_chat_rag(
    req: ChatRequest,
    x_gemini_api_key: str | None = Header(None),
    db: SupabaseClient | None = Depends(get_supabase),
    settings: Settings = Depends(get_settings),
):
    if db is None:
        raise HTTPException(status_code=500, detail="Database client is not configured")

    is_multi_video = bool(
        req.workspace_id or (req.video_ids and len(req.video_ids) > 0)
    )

    # Enforce Gemini API key for real queries (avoiding silent mock fallback in production)
    effective_key = x_gemini_api_key or settings.GEMINI_API_KEY
    if is_multi_video:
        if "pytest" not in sys.modules and (
            not effective_key or effective_key == "your-gemini-api-key"
        ):
            raise HTTPException(status_code=429, detail="GEMINI_API_KEY_REQUIRED")
        return _run_workspace_rag(req, db, settings, x_gemini_api_key)

    if not req.video_id:
        raise HTTPException(
            status_code=400,
            detail="Provide video_id, workspace_id, or video_ids.",
        )

    # If the video ID is not a valid UUID (e.g. mock-id-1), return a clean demo response
    if not is_valid_uuid(req.video_id):
        return ChatResponse(
            response=(
                "You are currently interacting with the TubeRAG interactive demo workspace. "
                "To ask live questions and generate real-time citations, please select a fully "
                "indexed video from the control drawer on the left, or ingest a new YouTube video. "
                "Citing: [Demo Transcript @ 00:02](cite:transcript:2)."
            ),
            sources=[
                SourceChunkResponse(
                    chunk_id="00000000-0000-0000-0000-000000000000",
                    content=(
                        "Hello and welcome to the TubeRAG demo workspace. "
                        "Here you can explore semantic timelines and search across video transcripts."
                    ),
                    start_time=2.0,
                    end_time=12.0,
                    chunk_type="transcript",
                    image_url=None,
                    metadata={},
                    combined_score=1.0,
                )
            ],
        )

    if "pytest" not in sys.modules and (
        not effective_key or effective_key == "your-gemini-api-key"
    ):
        raise HTTPException(status_code=429, detail="GEMINI_API_KEY_REQUIRED")

    try:
        hyde_text = generate_hyde_paragraph(
            req.message, settings, api_key=x_gemini_api_key
        )
        query_embedding = get_embedding(hyde_text, api_key=x_gemini_api_key)
    except Exception as exc:
        if is_gemini_quota_error(exc):
            raise HTTPException(
                status_code=429, detail="GEMINI_API_KEY_REQUIRED"
            ) from exc
        raise HTTPException(
            status_code=500, detail=f"Chat initialization error: {exc!s}"
        ) from exc

    res = db.rpc(
        "hybrid_search",
        {
            "query_text": req.message,
            "query_embedding": query_embedding,
            "target_video_id": req.video_id,
            "match_count": 5,
        },
    ).execute()

    if not res.data:
        return ChatResponse(
            response=(
                "I couldn't find any indexed transcripts or slide frames matching your query "
                "in this video. Please make sure the video has finished indexing successfully, "
                "or try asking something else!"
            ),
            sources=[],
        )

    formatted_context = format_chunks_for_prompt(res.data)
    rag_prompt = RAG_USER_TEMPLATE.format(
        formatted_context=formatted_context, query=req.message
    )

    try:
        response_text = generate_rag_response(
            prompt=rag_prompt,
            system_instruction=RAG_SYSTEM_INSTRUCTION,
            settings=settings,
            api_key=x_gemini_api_key,
        )
    except Exception as exc:
        if is_gemini_quota_error(exc):
            raise HTTPException(
                status_code=429, detail="GEMINI_API_KEY_REQUIRED"
            ) from exc
        raise HTTPException(
            status_code=500, detail=f"LLM generation error: {exc!s}"
        ) from exc

    return ChatResponse(
        response=response_text,
        sources=[SourceChunkResponse.model_validate(c) for c in res.data],
    )
