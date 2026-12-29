import random
from unittest.mock import MagicMock, patch

from fastapi.testclient import TestClient

from app.api.v1.webhook import verify_qstash_signature
from app.core.config import Settings, get_settings
from app.core.database import get_supabase
from app.main import app
from app.services.transcription import (
    get_embedding,
    parse_manual_transcript,
    time_aware_chunker,
)

client = TestClient(app)


def test_time_aware_chunker():
    items = [
        {"text": "Hello world", "start": 0.0, "duration": 1.0},
        {"text": "This is a sentence", "start": 2.0, "duration": 1.5},
        {
            "text": "A delayed text",
            "start": 10.0,
            "duration": 2.0,
        },  # Gap of 6.5s (> 3.0s max_gap)
    ]
    chunks = time_aware_chunker(items, max_chars=800, max_gap=3.0)
    assert len(chunks) == 2
    assert chunks[0]["content"] == "Hello world This is a sentence"
    assert chunks[0]["start_time"] == 0.0
    assert chunks[0]["end_time"] == 3.5
    assert chunks[1]["content"] == "A delayed text"
    assert chunks[1]["start_time"] == 10.0
    assert chunks[1]["end_time"] == 12.0


def test_get_embedding_is_deterministic_and_does_not_mutate_global_rng():
    random.seed(42)
    expected_next = random.random()

    random.seed(42)
    emb1 = get_embedding("deterministic sample text")
    emb2 = get_embedding("deterministic sample text")
    actual_next = random.random()

    assert len(emb1) == 768
    assert emb1 == emb2
    assert actual_next == expected_next


def test_parse_manual_transcript_formats():
    # Line-separated timestamps
    parsed_lines = parse_manual_transcript("0:00\nIntro text\n0:15\nMain point")
    assert len(parsed_lines) == 2
    assert parsed_lines[0]["start"] == 0.0
    assert parsed_lines[0]["duration"] == 15.0
    assert parsed_lines[1]["start"] == 15.0
    assert parsed_lines[1]["duration"] == 5.0

    # Inline bracketed HH:MM:SS timestamps
    parsed_inline = parse_manual_transcript("[01:02:03] Deep dive section")
    assert len(parsed_inline) == 1
    assert parsed_inline[0]["start"] == 3723.0
    assert "Deep dive section" in parsed_inline[0]["text"]

    # Plain text without timestamps falls back to sentence chunking
    plain = "First sentence here. Second sentence here."
    parsed_plain = parse_manual_transcript(plain, duration=100.0)
    assert len(parsed_plain) == 1
    assert parsed_plain[0]["start"] == 0.0
    assert parsed_plain[0]["duration"] == 100.0

    assert parse_manual_transcript("   ") == []


def test_process_video_webhook_native_success():
    mock_db = MagicMock()
    mock_video_select = MagicMock()
    mock_video_select.execute.return_value = MagicMock(
        data=[
            {
                "id": "test_video_uuid",
                "youtube_id": "dQw4w9WgXcQ",
                "title": "Rick Roll",
                "status": "pending",
                "duration": 210.0,
            }
        ]
    )
    mock_db.table.return_value.select.return_value.eq.return_value = mock_video_select

    mock_settings = Settings(
        ENVIRONMENT="production",
        BACKEND_URL="https://api.example.com",
        QSTASH_TOKEN="test-qstash-token",
    )
    app.dependency_overrides[get_supabase] = lambda: mock_db
    app.dependency_overrides[verify_qstash_signature] = lambda: None
    app.dependency_overrides[get_settings] = lambda: mock_settings

    try:
        with patch("youtube_transcript_api.YouTubeTranscriptApi.fetch") as mock_fetch:
            with patch("qstash.QStash") as mock_qstash:
                mock_fetch.return_value = [
                    {"text": "Never gonna give you up", "start": 0.0, "duration": 2.0}
                ]

                response = client.post(
                    "/api/v1/internal/process-video",
                    json={
                        "video_id": "test_video_uuid",
                        "step": "transcribe",
                        "offset": 0.0,
                    },
                )

                assert response.status_code == 200
                assert response.json() == {"status": "ok"}
                mock_qstash.assert_called_once()
                mock_db.table.assert_any_call("video_chunks")
                mock_db.table.assert_any_call("videos")
    finally:
        app.dependency_overrides.clear()


def test_process_video_webhook_fallback():
    mock_db = MagicMock()
    mock_video_select = MagicMock()
    mock_video_select.execute.return_value = MagicMock(
        data=[
            {
                "id": "test_video_uuid",
                "youtube_id": "dQw4w9WgXcQ",
                "title": "Rick Roll",
                "status": "pending",
                "duration": 1200.0,
            }
        ]
    )
    mock_db.table.return_value.select.return_value.eq.return_value = mock_video_select

    mock_settings = Settings(
        ENVIRONMENT="production",
        BACKEND_URL="https://api.example.com",
        QSTASH_TOKEN="test-qstash-token",
        SUPADATA_API_KEY="",
    )
    app.dependency_overrides[get_supabase] = lambda: mock_db
    app.dependency_overrides[verify_qstash_signature] = lambda: None
    app.dependency_overrides[get_settings] = lambda: mock_settings

    try:
        with patch(
            "youtube_transcript_api.YouTubeTranscriptApi.fetch",
            side_effect=Exception("No transcript"),
        ):
            with patch("app.api.v1.webhook.download_audio_segment") as mock_download:
                with patch("qstash.QStash") as mock_qstash:
                    response = client.post(
                        "/api/v1/internal/process-video",
                        json={
                            "video_id": "test_video_uuid",
                            "step": "transcribe",
                            "offset": 0.0,
                        },
                    )

                    assert response.status_code == 200
                    assert response.json() == {"status": "ok"}
                    mock_download.assert_called_once()
                    mock_qstash.assert_called_once()
                    mock_db.table.assert_any_call("videos")
    finally:
        app.dependency_overrides.clear()


def test_process_video_webhook_supadata_success():
    mock_db = MagicMock()
    mock_video_select = MagicMock()
    mock_video_select.execute.return_value = MagicMock(
        data=[
            {
                "id": "test_video_uuid",
                "youtube_id": "dQw4w9WgXcQ",
                "title": "Rick Roll",
                "status": "pending",
                "duration": 210.0,
            }
        ]
    )
    mock_db.table.return_value.select.return_value.eq.return_value = mock_video_select

    mock_settings = Settings(
        ENVIRONMENT="production",
        BACKEND_URL="https://api.example.com",
        QSTASH_TOKEN="test-qstash-token",
        SUPADATA_API_KEY="test-supadata-key",
    )
    app.dependency_overrides[get_supabase] = lambda: mock_db
    app.dependency_overrides[verify_qstash_signature] = lambda: None
    app.dependency_overrides[get_settings] = lambda: mock_settings

    try:
        with patch(
            "youtube_transcript_api.YouTubeTranscriptApi.fetch",
            side_effect=Exception("Blocked"),
        ):
            with patch(
                "app.api.v1.webhook.fetch_transcript_from_supadata"
            ) as mock_supadata:
                with patch(
                    "app.api.v1.webhook.download_audio_segment"
                ) as mock_download:
                    with patch("qstash.QStash") as mock_qstash:
                        mock_supadata.return_value = [
                            {
                                "text": "Never gonna give you up",
                                "start": 0.0,
                                "duration": 2.0,
                            }
                        ]

                        response = client.post(
                            "/api/v1/internal/process-video",
                            json={
                                "video_id": "test_video_uuid",
                                "step": "transcribe",
                                "offset": 0.0,
                            },
                        )

                        assert response.status_code == 200
                        assert response.json() == {"status": "ok"}
                        mock_supadata.assert_called_once_with(
                            "dQw4w9WgXcQ", "test-supadata-key"
                        )
                        mock_download.assert_not_called()
                        mock_qstash.assert_called_once()
    finally:
        app.dependency_overrides.clear()
