from unittest.mock import MagicMock, patch

import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.core.database import get_supabase
from app.core.helpers import resolve_backend_url
from app.main import app

client = TestClient(app)

USER_VIDEO_UUID = "33333333-3333-3333-3333-333333333333"
DEFAULT_VIDEO_UUID = "00000000-0000-0000-0000-000000000001"


def test_extract_youtube_id():
    from app.api.v1.ingest import extract_youtube_id

    assert (
        extract_youtube_id("https://www.youtube.com/watch?v=dQw4w9WgXcQ")
        == "dQw4w9WgXcQ"
    )
    assert extract_youtube_id("https://youtu.be/dQw4w9WgXcQ") == "dQw4w9WgXcQ"


def test_ingest_bad_url():
    response = client.post("/api/v1/ingest", json={"url": "bad_url"})
    assert response.status_code == 400


def test_ingest_reingest_clears_existing_chunks_and_saves_metadata():
    mock_db = MagicMock()
    videos_table = MagicMock()
    chunks_table = MagicMock()

    videos_table.select.return_value.eq.return_value.execute.return_value = MagicMock(
        data=[
            {
                "id": USER_VIDEO_UUID,
                "youtube_id": "abcdefghijk",
                "title": "Old Title",
                "status": "completed",
                "channel_name": None,
                "duration": None,
                "thumbnail_url": None,
            }
        ]
    )
    videos_table.update.return_value.eq.return_value.execute.return_value = MagicMock(
        data=[]
    )
    chunks_table.delete.return_value.eq.return_value.execute.return_value = MagicMock(
        data=[]
    )

    mock_db.table.side_effect = lambda name: (
        videos_table if name == "videos" else chunks_table
    )
    app.dependency_overrides[get_supabase] = lambda: mock_db

    try:
        with patch(
            "app.api.v1.ingest.get_youtube_metadata",
            return_value={
                "title": "New Title",
                "channel_name": "Tech Channel",
                "duration": 300.0,
                "thumbnail_url": "https://img.example.com/thumb.jpg",
            },
        ):
            with patch("app.api.v1.ingest.dispatch_ingest_task") as mock_dispatch:
                response = client.post(
                    "/api/v1/ingest",
                    json={"url": "https://www.youtube.com/watch?v=abcdefghijk"},
                )
                assert response.status_code == 202
                assert response.json()["video_id"] == USER_VIDEO_UUID
                assert response.json()["status"] == "pending"
                chunks_table.delete.assert_called_once()
                update_payload = videos_table.update.call_args[0][0]
                assert update_payload["channel_name"] == "Tech Channel"
                assert update_payload["duration"] == 300.0
                mock_dispatch.assert_called_once()
    finally:
        app.dependency_overrides.clear()


def test_ingest_manual_transcript():
    mock_db = MagicMock()
    videos_table = MagicMock()
    chunks_table = MagicMock()

    videos_table.select.return_value.eq.return_value.execute.return_value = MagicMock(
        data=[
            {
                "id": USER_VIDEO_UUID,
                "youtube_id": "dQw4w9WgXcQ",
                "title": "Rick Roll",
                "channel_name": "Rick Astley",
                "status": "failed",
                "duration": 210.0,
            }
        ]
    )
    videos_table.update.return_value.eq.return_value.execute.return_value = MagicMock(
        data=[]
    )
    chunks_table.delete.return_value.eq.return_value.execute.return_value = MagicMock(
        data=[]
    )
    chunks_table.insert.return_value.execute.return_value = MagicMock(data=[])

    mock_db.table.side_effect = lambda name: (
        videos_table if name == "videos" else chunks_table
    )
    app.dependency_overrides[get_supabase] = lambda: mock_db

    try:
        with patch("app.api.v1.ingest.get_embedding", return_value=[0.1] * 768):
            with patch("app.api.v1.ingest.dispatch_ingest_task") as mock_dispatch:
                response = client.post(
                    "/api/v1/ingest/manual",
                    json={
                        "video_id": USER_VIDEO_UUID,
                        "transcript_text": "0:00\nNever gonna give you up\n0:02\nNever gonna let you down",
                        "workspace_id": "ws-123",
                    },
                )

                assert response.status_code == 200
                assert response.json() == {"status": "ok"}

                # Batched insert with full required metadata
                chunks_table.insert.assert_called_once()
                inserted_rows = chunks_table.insert.call_args[0][0]
                assert isinstance(inserted_rows, list)
                assert len(inserted_rows) >= 1
                meta = inserted_rows[0]["metadata"]
                assert meta["video_id"] == USER_VIDEO_UUID
                assert meta["workspace_id"] == "ws-123"
                assert meta["channel_name"] == "Rick Astley"
                assert "start_time" in meta
                assert "end_time" in meta
                mock_dispatch.assert_called_once()
    finally:
        app.dependency_overrides.clear()


def test_delete_video_rejects_default_uuid():
    mock_db = MagicMock()
    app.dependency_overrides[get_supabase] = lambda: mock_db
    try:
        response = client.delete(f"/api/v1/videos/{DEFAULT_VIDEO_UUID}")
        assert response.status_code == 400
        mock_db.table.assert_not_called()
    finally:
        app.dependency_overrides.clear()


def test_delete_video_rejects_default_youtube_id_from_db():
    mock_db = MagicMock()
    mock_db.table.return_value.select.return_value.eq.return_value.execute.return_value = MagicMock(
        data=[{"id": USER_VIDEO_UUID, "youtube_id": "dQw4w9WgXcQ"}]
    )
    app.dependency_overrides[get_supabase] = lambda: mock_db
    try:
        response = client.delete(f"/api/v1/videos/{USER_VIDEO_UUID}")
        assert response.status_code == 400
        mock_db.table.return_value.delete.assert_not_called()
    finally:
        app.dependency_overrides.clear()


def test_delete_video_invalid_uuid_returns_422():
    response = client.delete("/api/v1/videos/not-a-uuid,id.neq.0")
    assert response.status_code == 422


def test_delete_video_missing_returns_404():
    mock_db = MagicMock()
    mock_db.table.return_value.select.return_value.eq.return_value.execute.return_value = MagicMock(
        data=[]
    )
    app.dependency_overrides[get_supabase] = lambda: mock_db
    try:
        response = client.delete(f"/api/v1/videos/{USER_VIDEO_UUID}")
        assert response.status_code == 404
    finally:
        app.dependency_overrides.clear()


def test_delete_video_success():
    mock_db = MagicMock()
    mock_db.table.return_value.select.return_value.eq.return_value.execute.return_value = MagicMock(
        data=[{"id": USER_VIDEO_UUID, "youtube_id": "abcdefghijk"}]
    )
    mock_db.table.return_value.delete.return_value.eq.return_value.execute.return_value = MagicMock(
        data=[]
    )
    app.dependency_overrides[get_supabase] = lambda: mock_db
    try:
        response = client.delete(f"/api/v1/videos/{USER_VIDEO_UUID}")
        assert response.status_code == 200
        assert response.json()["status"] == "success"
        mock_db.table.return_value.delete.return_value.eq.assert_called_once_with(
            "id", USER_VIDEO_UUID
        )
    finally:
        app.dependency_overrides.clear()


def test_resolve_backend_url_ignores_spoofed_headers_in_prod():
    fake_request = MagicMock()
    fake_request.headers = {
        "x-forwarded-host": "evil.attacker.example",
        "x-forwarded-proto": "https",
    }
    fake_request.base_url.hostname = "evil.attacker.example"

    prod_settings = Settings(ENVIRONMENT="production", BACKEND_URL="")
    with pytest.raises(ValueError, match="BACKEND_URL"):
        resolve_backend_url(fake_request, prod_settings)

    configured_prod = Settings(
        ENVIRONMENT="production", BACKEND_URL="https://api.tuberag.example/"
    )
    assert (
        resolve_backend_url(fake_request, configured_prod)
        == "https://api.tuberag.example"
    )
