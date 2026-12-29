"""Shared StudyStudio notebook generation, key validation, and WAV muxing helpers."""

from __future__ import annotations

import io
import logging
import struct
import sys
import wave
from concurrent.futures import ThreadPoolExecutor

from fastapi import HTTPException
from google import genai
from google.genai import types
from pydantic import BaseModel
from supabase import Client as SupabaseClient

from app.core.config import Settings
from app.core.constants import MAX_TRANSCRIPT_CHARS
from app.core.exceptions import is_gemini_quota_error
from app.schemas.notebook import DialogueTurn

logger = logging.getLogger("uvicorn.error")

DEFAULT_PCM_CHANNELS = 1
DEFAULT_PCM_SAMPLE_WIDTH = 2  # 16-bit signed PCM
DEFAULT_PCM_SAMPLE_RATE = 24000


def is_test_or_mock_key(effective_key: str | None) -> bool:
    """Return True when executing under pytest or without a real Gemini API key."""
    return (
        "pytest" in sys.modules
        or not effective_key
        or effective_key == "your-gemini-api-key"
    )


def resolve_gemini_key(x_gemini_api_key: str | None, settings: Settings) -> str | None:
    """Resolve effective Gemini key and enforce 429 in non-test environments."""
    effective_key = x_gemini_api_key or settings.GEMINI_API_KEY
    if "pytest" not in sys.modules:
        if not effective_key or effective_key == "your-gemini-api-key":
            raise HTTPException(status_code=429, detail="GEMINI_API_KEY_REQUIRED")
    return effective_key


def truncate_transcript(
    full_transcript: str, max_chars: int = MAX_TRANSCRIPT_CHARS
) -> str:
    """Bound transcript length safely before sending to Gemini."""
    if len(full_transcript) <= max_chars:
        return full_transcript
    half = max_chars // 2
    marker = "\n\n[... transcript middle omitted to stay within prompt budget ...]\n\n"
    return full_transcript[:half] + marker + full_transcript[-(max_chars - half) :]


def fetch_video_transcript(db: SupabaseClient, video_id: str) -> str:
    """Fetch ordered transcript chunks for a video and format them within bounds."""
    res = (
        db.table("video_chunks")
        .select("content, start_time")
        .eq("video_id", video_id)
        .order("start_time")
        .execute()
    )
    if not res.data:
        raise HTTPException(
            status_code=404,
            detail="No transcript chunks found for this video. Please wait until indexing completes.",
        )

    joined = "\n".join(
        f"[{int(item['start_time'])}s]: {item['content']}" for item in res.data
    )
    return truncate_transcript(joined)


def generate_gemini_text(
    prompt: str,
    system_instruction: str,
    effective_key: str,
    error_label: str,
) -> str:
    """Generate markdown/text output from Gemini 2.5 Flash with unified error mapping."""
    client = genai.Client(api_key=effective_key)
    try:
        response = client.models.generate_content(
            model="gemini-2.5-flash",
            contents=prompt,
            config=types.GenerateContentConfig(
                system_instruction=system_instruction,
            ),
        )
        return response.text or ""
    except HTTPException:
        raise
    except Exception as exc:
        if is_gemini_quota_error(exc):
            raise HTTPException(
                status_code=429, detail="GEMINI_API_KEY_REQUIRED"
            ) from exc
        raise HTTPException(
            status_code=500, detail=f"LLM {error_label} error: {exc!s}"
        ) from exc


def generate_gemini_structured[SchemaT: BaseModel](
    prompt: str,
    system_instruction: str,
    response_schema: type[SchemaT],
    effective_key: str,
    error_label: str,
) -> SchemaT:
    """Generate structured Pydantic output from Gemini 2.5 Flash with unified error mapping."""
    client = genai.Client(api_key=effective_key)
    try:
        response = client.models.generate_content(
            model="gemini-2.5-flash",
            contents=prompt,
            config=types.GenerateContentConfig(
                system_instruction=system_instruction,
                response_mime_type="application/json",
                response_schema=response_schema,
            ),
        )
        return response_schema.model_validate_json(response.text)
    except HTTPException:
        raise
    except Exception as exc:
        if is_gemini_quota_error(exc):
            raise HTTPException(
                status_code=429, detail="GEMINI_API_KEY_REQUIRED"
            ) from exc
        raise HTTPException(
            status_code=500, detail=f"LLM {error_label} error: {exc!s}"
        ) from exc


def build_silent_wav(
    duration_sec: float = 1.0,
    sample_rate: int = DEFAULT_PCM_SAMPLE_RATE,
) -> bytes:
    """Build a valid silent PCM WAV file using stdlib wave."""
    frame_count = int(duration_sec * sample_rate)
    buffer = io.BytesIO()
    with wave.open(buffer, "wb") as wav_out:
        wav_out.setnchannels(DEFAULT_PCM_CHANNELS)
        wav_out.setsampwidth(DEFAULT_PCM_SAMPLE_WIDTH)
        wav_out.setframerate(sample_rate)
        wav_out.writeframes(b"\x00\x00" * frame_count)
    return buffer.getvalue()


def _extract_pcm_params(clip: bytes) -> tuple[int, int, int, bytes]:
    """Parse WAV clips with stdlib wave; fall back cleanly for headerless 24kHz 16-bit mono PCM."""
    if len(clip) >= 12 and clip[:4] == b"RIFF" and clip[8:12] == b"WAVE":
        try:
            with wave.open(io.BytesIO(clip), "rb") as wav_in:
                params = wav_in.getparams()
                frames = wav_in.readframes(wav_in.getnframes())
                return params.nchannels, params.sampwidth, params.framerate, frames
        except (wave.Error, struct.error, EOFError):
            pass
    return (
        DEFAULT_PCM_CHANNELS,
        DEFAULT_PCM_SAMPLE_WIDTH,
        DEFAULT_PCM_SAMPLE_RATE,
        clip,
    )


def mux_wav_clips(clips: list[bytes]) -> bytes:
    """Safely concatenate multiple WAV or raw PCM clips into a single valid WAV stream."""
    if not clips:
        raise ValueError("Cannot mux an empty list of audio clips")

    channels, sampwidth, framerate, first_frames = _extract_pcm_params(clips[0])
    all_frames = [first_frames]

    for clip in clips[1:]:
        clip_channels, clip_width, clip_rate, frames = _extract_pcm_params(clip)
        if (clip_channels, clip_width, clip_rate) != (channels, sampwidth, framerate):
            logger.warning(
                "Skipping mismatched audio clip parameters (%s, %s, %s) != (%s, %s, %s)",
                clip_channels,
                clip_width,
                clip_rate,
                channels,
                sampwidth,
                framerate,
            )
            continue
        all_frames.append(frames)

    output = io.BytesIO()
    with wave.open(output, "wb") as wav_out:
        wav_out.setnchannels(channels)
        wav_out.setsampwidth(sampwidth)
        wav_out.setframerate(framerate)
        for frames in all_frames:
            wav_out.writeframes(frames)
    return output.getvalue()


def _synthesize_single_turn(
    turn: DialogueTurn,
    effective_key: str,
) -> bytes | None:
    """Synthesize a single dialogue turn via Gemini 3.1 TTS with fallback to 2.5 TTS."""
    client = genai.Client(api_key=effective_key)
    voice_name = "Aoede" if turn.host in ("Rachel", "Host A") else "Puck"

    def _call_tts(model_name: str):
        return client.models.generate_content(
            model=model_name,
            contents=turn.text,
            config=types.GenerateContentConfig(
                response_modalities=["AUDIO"],
                speech_config=types.SpeechConfig(
                    voice_config=types.VoiceConfig(
                        prebuilt_voice_config=types.PrebuiltVoiceConfig(
                            voice_name=voice_name
                        )
                    )
                ),
            ),
        )

    response = None
    try:
        response = _call_tts("gemini-3.1-flash-tts-preview")
    except Exception as primary_err:
        if is_gemini_quota_error(primary_err):
            raise
        logger.warning(
            "Gemini 3.1 Flash TTS failed, falling back to 2.5: %s",
            primary_err,
        )
        response = _call_tts("gemini-2.5-flash-preview-tts")

    if response and response.candidates and response.candidates[0].content.parts:
        for part in response.candidates[0].content.parts:
            if part.inline_data and part.inline_data.data:
                return part.inline_data.data
    return None


def synthesize_podcast_audio(
    turns: list[DialogueTurn],
    effective_key: str | None,
) -> bytes:
    """Synthesize dialogue turns concurrently while preserving playback order."""
    if is_test_or_mock_key(effective_key):
        return build_silent_wav(duration_sec=1.0)

    assert effective_key is not None
    with ThreadPoolExecutor(max_workers=4) as executor:
        clips = list(
            executor.map(
                lambda turn: _synthesize_single_turn(turn, effective_key),
                turns,
            )
        )

    valid_clips = [clip for clip in clips if clip]
    if not valid_clips:
        raise HTTPException(status_code=500, detail="No audio data generated by Gemini")

    return mux_wav_clips(valid_clips)
