import io
import wave
from unittest.mock import MagicMock

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.core.database import get_supabase
from app.main import app
from app.services.notebook_service import build_silent_wav, mux_wav_clips

client = TestClient(app)
VIDEO_UUID = "11111111-1111-1111-1111-111111111111"


def _make_mock_db(chunks: list[dict]) -> MagicMock:
    db = MagicMock()
    (
        db.table.return_value.select.return_value.eq.return_value.order.return_value.execute.return_value
    ) = MagicMock(data=chunks)
    return db


def test_notebook_endpoints_success():
    mock_db = _make_mock_db([{"content": "Intro to vectors", "start_time": 0.0}])
    app.dependency_overrides[get_supabase] = lambda: mock_db

    try:
        outline_res = client.post(
            "/api/v1/notebook/outline", json={"video_id": VIDEO_UUID}
        )
        assert outline_res.status_code == 200
        assert "outline" in outline_res.json()

        podcast_res = client.post(
            "/api/v1/notebook/podcast", json={"video_id": VIDEO_UUID}
        )
        assert podcast_res.status_code == 200
        assert len(podcast_res.json()["script"]) >= 2

        mindmap_res = client.post(
            "/api/v1/notebook/mindmap", json={"video_id": VIDEO_UUID}
        )
        assert mindmap_res.status_code == 200
        assert "branches" in mindmap_res.json()

        notes_res = client.post("/api/v1/notebook/notes", json={"video_id": VIDEO_UUID})
        assert notes_res.status_code == 200
        assert "notes" in notes_res.json()
    finally:
        app.dependency_overrides.clear()


def test_notebook_empty_chunks_returns_404():
    app.dependency_overrides[get_supabase] = lambda: _make_mock_db([])
    try:
        for endpoint in ("outline", "podcast", "mindmap", "notes"):
            res = client.post(
                f"/api/v1/notebook/{endpoint}", json={"video_id": VIDEO_UUID}
            )
            assert res.status_code == 404
    finally:
        app.dependency_overrides.clear()


def test_podcast_audio_returns_valid_wav():
    res = client.post(
        "/api/v1/notebook/podcast-audio",
        json={
            "script": [
                {"host": "Rachel", "text": "Welcome back!"},
                {"host": "Liam", "text": "Glad to be here."},
            ]
        },
    )
    assert res.status_code == 200
    assert res.headers["content-type"] == "audio/wav"

    with wave.open(io.BytesIO(res.content), "rb") as wav_in:
        assert wav_in.getnchannels() == 1
        assert wav_in.getframerate() == 24000
        assert wav_in.getnframes() > 0


def test_mux_wav_clips_combines_wav_and_raw_pcm():
    wav_a = build_silent_wav(duration_sec=0.1, sample_rate=24000)
    raw_pcm_b = b"\x00\x00" * 2400  # 0.1s of 24kHz 16-bit mono PCM

    combined = mux_wav_clips([wav_a, raw_pcm_b])
    with wave.open(io.BytesIO(combined), "rb") as wav_in:
        assert wav_in.getnchannels() == 1
        assert wav_in.getframerate() == 24000
        assert wav_in.getnframes() == 4800


def test_resolve_gemini_key_enforces_429_outside_pytest():
    from app.services import notebook_service

    settings = Settings(GEMINI_API_KEY="")
    with pytest.raises(HTTPException) as exc_info:
        with _WithoutPytest():
            notebook_service.resolve_gemini_key(None, settings)
    assert exc_info.value.status_code == 429
    assert exc_info.value.detail == "GEMINI_API_KEY_REQUIRED"


class _WithoutPytest:
    def __enter__(self):
        import sys

        self._saved = sys.modules.pop("pytest", None)

    def __exit__(self, *args):
        import sys

        if self._saved is not None:
            sys.modules["pytest"] = self._saved
