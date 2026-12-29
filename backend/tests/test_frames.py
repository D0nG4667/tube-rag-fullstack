from unittest.mock import MagicMock, patch

import numpy as np
from fastapi.testclient import TestClient

from app.api.v1.ingest import get_supabase
from app.api.v1.webhook import verify_qstash_signature
from app.main import app
from app.services.frame_extractor import SlideAnalysis, calculate_ssim

client = TestClient(app)


def test_calculate_ssim():
    img1 = np.ones((100, 100, 3), dtype=np.uint8) * 255
    img2 = np.ones((100, 100, 3), dtype=np.uint8) * 255
    img3 = np.zeros((100, 100, 3), dtype=np.uint8)

    # Matching images should have SSIM of 1.0
    assert calculate_ssim(img1, img2) == 1.0
    # Completely opposite images should have much lower SSIM
    assert calculate_ssim(img1, img3) < 0.5


def test_process_video_webhook_extract_frames():
    mock_db = MagicMock()
    videos_table = MagicMock()
    chunks_table = MagicMock()

    videos_table.select.return_value.eq.return_value.execute.return_value = MagicMock(
        data=[
            {
                "id": "test_video_uuid",
                "youtube_id": "dQw4w9WgXcQ",
                "title": "Rick Roll",
                "status": "processing_frames",
                "duration": 500.0,  # Finished frame segment (500 < 600) -> status goes to completed
            }
        ]
    )
    videos_table.update.return_value.eq.return_value.execute.return_value = MagicMock(
        data=[]
    )
    # Ensure the error-recovery branch cannot masquerade as success
    chunks_table.select.return_value.eq.return_value.eq.return_value.execute.return_value = MagicMock(
        data=[]
    )
    chunks_table.insert.return_value.execute.return_value = MagicMock(data=[])

    def table_router(name: str):
        if name == "videos":
            return videos_table
        if name == "video_chunks":
            return chunks_table
        return MagicMock()

    mock_db.table.side_effect = table_router

    app.dependency_overrides[get_supabase] = lambda: mock_db
    app.dependency_overrides[verify_qstash_signature] = lambda: None

    try:
        with patch("app.api.v1.webhook.download_video_segment") as mock_download:
            with patch("qstash.QStash"):
                response = client.post(
                    "/api/v1/internal/process-video",
                    json={
                        "video_id": "test_video_uuid",
                        "step": "extract_frames",
                        "offset": 0.0,
                    },
                )

                assert response.status_code == 200
                assert response.json() == {"status": "ok"}
                mock_download.assert_called_once()

                chunks_table.insert.assert_called_once()
                inserted_chunk = chunks_table.insert.call_args[0][0]
                assert inserted_chunk["chunk_type"] == "visual_frame"
                assert "Mock Slide Title" in inserted_chunk["content"]

                videos_table.update.assert_called_once_with(
                    {"status": "completed", "current_offset": 500.0}
                )
    finally:
        app.dependency_overrides.clear()


def test_process_video_webhook_skips_non_new_slide():
    mock_db = MagicMock()
    videos_table = MagicMock()
    chunks_table = MagicMock()

    videos_table.select.return_value.eq.return_value.execute.return_value = MagicMock(
        data=[
            {
                "id": "test_video_uuid",
                "youtube_id": "dQw4w9WgXcQ",
                "title": "Rick Roll",
                "status": "processing_frames",
                "duration": 500.0,
            }
        ]
    )
    videos_table.update.return_value.eq.return_value.execute.return_value = MagicMock(
        data=[]
    )
    chunks_table.select.return_value.eq.return_value.eq.return_value.execute.return_value = MagicMock(
        data=[]
    )

    mock_db.table.side_effect = lambda name: (
        videos_table if name == "videos" else chunks_table
    )

    app.dependency_overrides[get_supabase] = lambda: mock_db
    app.dependency_overrides[verify_qstash_signature] = lambda: None

    try:
        with patch("app.api.v1.webhook.download_video_segment"):
            with patch(
                "app.api.v1.webhook.analyze_frame_with_gemini",
                return_value=SlideAnalysis(
                    slide_title="Unchanged",
                    ocr_text="Same slide",
                    code_snippets=[],
                    visual_description="Duplicate layout",
                    contains_new_content=False,
                ),
            ):
                response = client.post(
                    "/api/v1/internal/process-video",
                    json={
                        "video_id": "test_video_uuid",
                        "step": "extract_frames",
                        "offset": 0.0,
                    },
                )

                assert response.status_code == 200
                assert response.json() == {"status": "ok"}
                chunks_table.insert.assert_not_called()
                videos_table.update.assert_called_once_with(
                    {"status": "completed", "current_offset": 500.0}
                )
    finally:
        app.dependency_overrides.clear()
