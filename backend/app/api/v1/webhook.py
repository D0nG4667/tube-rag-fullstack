import functools
import os
import sys
import tempfile

import anyio
import cv2
import numpy as np
from fastapi import APIRouter, Depends, HTTPException, Request
from qstash import Receiver
from qstash.errors import SignatureError
from supabase import Client as SupabaseClient
from youtube_transcript_api import YouTubeTranscriptApi
from youtube_transcript_api.proxies import GenericProxyConfig

from app.core.config import Settings, get_settings
from app.core.constants import CHUNK_INSERT_BATCH_SIZE
from app.core.database import get_supabase
from app.core.helpers import (
    IngestStep,
    dispatch_ingest_task,
    logger,
    resolve_backend_url,
)
from app.schemas import ProcessVideoWebhookRequest, WebhookStatusResponse
from app.services.frame_extractor import (
    analyze_frame_with_gemini,
    calculate_ssim,
    download_video_segment,
    extract_frames_from_video,
)
from app.services.transcription import (
    download_audio_segment,
    fetch_transcript_from_supadata,
    get_embedding,
    time_aware_chunker,
    transcribe_audio_with_gemini,
)

router = APIRouter()

SEGMENT_WINDOW_SECONDS = 600.0


async def verify_qstash_signature(
    request: Request,
    settings: Settings = Depends(get_settings),
) -> None:
    if settings.ENVIRONMENT == "local" and not settings.QSTASH_CURRENT_SIGNING_KEY:
        return

    signature = request.headers.get("Upstash-Signature") or request.headers.get(
        "signature"
    )
    if not signature:
        raise HTTPException(status_code=401, detail="Signature missing")

    body = await request.body()
    try:
        receiver = Receiver(
            current_signing_key=settings.QSTASH_CURRENT_SIGNING_KEY,
            next_signing_key=settings.QSTASH_NEXT_SIGNING_KEY,
        )
        receiver.verify(signature=signature, body=body.decode("utf-8"))
    except SignatureError as exc:
        raise HTTPException(
            status_code=401, detail=f"Invalid signature: {exc}"
        ) from exc


def _build_chunk_metadata(
    *,
    video_id: str,
    workspace_id: str | None,
    channel_name: str | None,
    start_time: float,
    end_time: float,
    extra: dict | None = None,
) -> dict:
    metadata: dict[str, object] = {
        "video_id": video_id,
        "workspace_id": workspace_id,
        "channel_name": channel_name,
        "start_time": start_time,
        "end_time": end_time,
    }
    if extra:
        metadata.update(extra)
    return metadata


def _insert_chunks_in_batches(db: SupabaseClient, rows: list[dict]) -> None:
    for start_idx in range(0, len(rows), CHUNK_INSERT_BATCH_SIZE):
        batch = rows[start_idx : start_idx + CHUNK_INSERT_BATCH_SIZE]
        db.table("video_chunks").insert(batch).execute()


def process_video_task(
    video_id: str,
    step: IngestStep,
    offset: float,
    db: SupabaseClient,
    settings: Settings,
    backend_url: str | None = None,
    gemini_api_key: str | None = None,
    workspace_id: str | None = None,
) -> dict[str, str]:
    """Execute one step of the QStash-driven video ingestion state machine."""
    base_url = (backend_url or settings.BACKEND_URL or "").rstrip("/")

    res = db.table("videos").select("*").eq("id", video_id).execute()
    if not res.data:
        raise ValueError("Video not found")
    video = res.data[0]
    channel_name = video.get("channel_name")
    raw_duration = video.get("duration")
    known_duration = (
        float(raw_duration) if raw_duration and float(raw_duration) > 0 else None
    )
    yt_url = f"https://www.youtube.com/watch?v={video['youtube_id']}"

    if step == "transcribe":

        def save_transcript_and_advance(raw_items_list: list) -> None:
            chunks = time_aware_chunker(raw_items_list)
            rows = [
                {
                    "video_id": video_id,
                    "content": ch["content"],
                    "embedding": get_embedding(ch["content"], api_key=gemini_api_key),
                    "start_time": ch["start_time"],
                    "end_time": ch["end_time"],
                    "chunk_type": "transcript",
                    "metadata": _build_chunk_metadata(
                        video_id=video_id,
                        workspace_id=workspace_id,
                        channel_name=channel_name,
                        start_time=ch["start_time"],
                        end_time=ch["end_time"],
                    ),
                }
                for ch in chunks
            ]
            if rows:
                _insert_chunks_in_batches(db, rows)

            db.table("videos").update(
                {"status": "processing_frames", "current_offset": 0.0}
            ).eq("id", video_id).execute()

            dispatch_ingest_task(
                video_id=video_id,
                step="extract_frames",
                offset=0.0,
                settings=settings,
                backend_url=base_url,
                gemini_api_key=gemini_api_key,
                workspace_id=workspace_id,
            )

        # Tier 1: Native YouTube transcript
        try:
            if settings.YOUTUBE_PROXY:
                proxy_config = GenericProxyConfig(
                    http_url=settings.YOUTUBE_PROXY,
                    https_url=settings.YOUTUBE_PROXY,
                )
                api = YouTubeTranscriptApi(proxy_config=proxy_config)
            else:
                api = YouTubeTranscriptApi()

            raw_items = list(api.fetch(video["youtube_id"]))
            save_transcript_and_advance(raw_items)
            return {"status": "ok"}
        except Exception as exc:
            logger.info("Native transcript failed: %s. Attempting Supadata...", exc)

        # Tier 2: Supadata transcript
        if settings.SUPADATA_API_KEY:
            try:
                raw_items = fetch_transcript_from_supadata(
                    video["youtube_id"], settings.SUPADATA_API_KEY
                )
                save_transcript_and_advance(raw_items)
                return {"status": "ok"}
            except Exception as exc_supa:
                logger.info(
                    "Supadata transcript failed: %s. Falling back to Gemini transcription...",
                    exc_supa,
                )
        else:
            logger.info(
                "Supadata API key not configured. Falling back to Gemini transcription..."
            )

        # Tier 3: Audio segment download + Gemini transcription
        try:
            tmp_audio = os.path.join(
                tempfile.gettempdir(), f"audio_{video_id}_{offset}.m4a"
            )
            transcript_text = ""
            try:
                download_audio_segment(
                    yt_url,
                    offset,
                    offset + SEGMENT_WINDOW_SECONDS,
                    tmp_audio,
                    youtube_proxy=settings.YOUTUBE_PROXY,
                )
                transcript_text = (
                    transcribe_audio_with_gemini(tmp_audio, api_key=gemini_api_key)
                    or ""
                ).strip()

                if transcript_text:
                    end_time = offset + SEGMENT_WINDOW_SECONDS
                    embedding = get_embedding(transcript_text, api_key=gemini_api_key)
                    db.table("video_chunks").insert(
                        {
                            "video_id": video_id,
                            "content": transcript_text,
                            "embedding": embedding,
                            "start_time": offset,
                            "end_time": end_time,
                            "chunk_type": "transcript",
                            "metadata": _build_chunk_metadata(
                                video_id=video_id,
                                workspace_id=workspace_id,
                                channel_name=channel_name,
                                start_time=offset,
                                end_time=end_time,
                            ),
                        }
                    ).execute()
            finally:
                if os.path.exists(tmp_audio):
                    try:
                        os.remove(tmp_audio)
                    except OSError:
                        pass

            has_more_audio = bool(
                known_duration is not None
                and offset + SEGMENT_WINDOW_SECONDS < known_duration
            )
            if has_more_audio and transcript_text:
                next_offset = offset + SEGMENT_WINDOW_SECONDS
                db.table("videos").update(
                    {"status": "transcribing", "current_offset": next_offset}
                ).eq("id", video_id).execute()

                dispatch_ingest_task(
                    video_id=video_id,
                    step="transcribe",
                    offset=next_offset,
                    settings=settings,
                    backend_url=base_url,
                    gemini_api_key=gemini_api_key,
                    workspace_id=workspace_id,
                )
            else:
                db.table("videos").update(
                    {"status": "processing_frames", "current_offset": 0.0}
                ).eq("id", video_id).execute()

                dispatch_ingest_task(
                    video_id=video_id,
                    step="extract_frames",
                    offset=0.0,
                    settings=settings,
                    backend_url=base_url,
                    gemini_api_key=gemini_api_key,
                    workspace_id=workspace_id,
                )
        except Exception as exc_fallback:
            logger.error(
                "Fallback transcription failed: %s", exc_fallback, exc_info=True
            )
            db.table("videos").update({"status": "failed"}).eq("id", video_id).execute()
            raise exc_fallback

    elif step == "extract_frames":
        tmp_video = os.path.join(
            tempfile.gettempdir(), f"video_{video_id}_{offset}.mp4"
        )
        extracted_any_frame = False
        try:
            try:
                download_video_segment(
                    yt_url,
                    offset,
                    offset + SEGMENT_WINDOW_SECONDS,
                    tmp_video,
                    youtube_proxy=settings.YOUTUBE_PROXY,
                )
                frames = extract_frames_from_video(tmp_video, interval_sec=10.0)
                extracted_any_frame = len(frames) > 0

                prev_img = None
                for timestamp, frame_bytes in frames:
                    nparr = np.frombuffer(frame_bytes, np.uint8)
                    img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
                    if img is None:
                        continue

                    if prev_img is not None:
                        sim = calculate_ssim(img, prev_img)
                        if sim >= 0.95:
                            continue

                    prev_img = img

                    slide_analysis = analyze_frame_with_gemini(
                        frame_bytes, api_key=gemini_api_key
                    )
                    if not slide_analysis or not slide_analysis.contains_new_content:
                        continue

                    start_time = offset + timestamp
                    end_time = start_time + 10.0
                    storage_path = f"{video_id}/{start_time}.webp"
                    storage_url = f"https://mock.storage/{storage_path}"

                    if not ("pytest" in sys.modules or not settings.SUPABASE_URL):
                        try:
                            db.storage.from_("video-frames").upload(
                                path=storage_path,
                                file=frame_bytes,
                                file_options={"content-type": "image/webp"},
                            )
                            storage_url = db.storage.from_(
                                "video-frames"
                            ).get_public_url(storage_path)
                        except Exception as exc_storage:
                            logger.error(
                                "Failed to upload frame to storage: %s",
                                exc_storage,
                                exc_info=True,
                            )

                    db.table("video_chunks").insert(
                        {
                            "video_id": video_id,
                            "content": (
                                f"Slide: {slide_analysis.slide_title or ''}\n"
                                f"OCR Text: {slide_analysis.ocr_text}\n"
                                f"Visual Description: {slide_analysis.visual_description}"
                            ),
                            "embedding": get_embedding(
                                slide_analysis.ocr_text, api_key=gemini_api_key
                            ),
                            "start_time": start_time,
                            "end_time": end_time,
                            "chunk_type": "visual_frame",
                            "image_url": storage_url,
                            "metadata": _build_chunk_metadata(
                                video_id=video_id,
                                workspace_id=workspace_id,
                                channel_name=channel_name,
                                start_time=start_time,
                                end_time=end_time,
                                extra={
                                    "slide_title": slide_analysis.slide_title,
                                    "code_snippets": slide_analysis.code_snippets,
                                },
                            ),
                        }
                    ).execute()
            except Exception as exc_frame:
                logger.error(
                    "Frame extraction segment failed: %s", exc_frame, exc_info=True
                )
                chunks_res = (
                    db.table("video_chunks")
                    .select("id")
                    .eq("video_id", video_id)
                    .eq("chunk_type", "transcript")
                    .execute()
                )
                if chunks_res.data:
                    logger.warning(
                        "Transcript chunks exist. Completing video without further visual frames."
                    )
                    final_offset = (
                        known_duration
                        if known_duration is not None
                        else offset + SEGMENT_WINDOW_SECONDS
                    )
                    db.table("videos").update(
                        {"status": "completed", "current_offset": final_offset}
                    ).eq("id", video_id).execute()
                    return {"status": "ok"}
                db.table("videos").update({"status": "failed"}).eq(
                    "id", video_id
                ).execute()
                raise exc_frame
        finally:
            if os.path.exists(tmp_video):
                try:
                    os.remove(tmp_video)
                except OSError:
                    pass

        has_more_frames = bool(
            known_duration is not None
            and offset + SEGMENT_WINDOW_SECONDS < known_duration
            and extracted_any_frame
        )
        if has_more_frames:
            next_offset = offset + SEGMENT_WINDOW_SECONDS
            db.table("videos").update(
                {"status": "processing_frames", "current_offset": next_offset}
            ).eq("id", video_id).execute()

            dispatch_ingest_task(
                video_id=video_id,
                step="extract_frames",
                offset=next_offset,
                settings=settings,
                backend_url=base_url,
                gemini_api_key=gemini_api_key,
                workspace_id=workspace_id,
            )
        else:
            final_offset = known_duration if known_duration is not None else offset
            db.table("videos").update(
                {"status": "completed", "current_offset": final_offset}
            ).eq("id", video_id).execute()

    return {"status": "ok"}


@router.post(
    "/api/v1/internal/process-video",
    response_model=WebhookStatusResponse,
)
async def process_video_webhook(
    req_data: ProcessVideoWebhookRequest,
    request: Request,
    db: SupabaseClient | None = Depends(get_supabase),
    settings: Settings = Depends(get_settings),
    sig_verify: None = Depends(verify_qstash_signature),
):
    if db is None:
        raise HTTPException(status_code=500, detail="Database client is not configured")

    backend_url = resolve_backend_url(request, settings)

    try:
        result = await anyio.to_thread.run_sync(
            functools.partial(
                process_video_task,
                video_id=req_data.video_id,
                step=req_data.step,
                offset=req_data.offset,
                db=db,
                settings=settings,
                backend_url=backend_url,
                gemini_api_key=req_data.gemini_api_key,
                workspace_id=req_data.workspace_id,
            )
        )
        return WebhookStatusResponse(status=result["status"])
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
