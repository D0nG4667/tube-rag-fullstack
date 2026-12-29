from unittest.mock import MagicMock

from fastapi.testclient import TestClient

from app.api.v1.chat import is_valid_uuid
from app.core.database import get_supabase
from app.core.exceptions import is_gemini_quota_error
from app.main import app

client = TestClient(app)

VALID_VIDEO_UUID = "11111111-1111-1111-1111-111111111111"
SECOND_VIDEO_UUID = "22222222-2222-2222-2222-222222222222"


def test_is_valid_uuid_rejects_test_backdoor():
    assert is_valid_uuid(VALID_VIDEO_UUID) is True
    assert is_valid_uuid("test_video_uuid") is False
    assert is_valid_uuid("mock-id-1") is False


def test_chat_endpoint_success():
    mock_db = MagicMock()

    mock_rpc = MagicMock()
    mock_rpc.execute.return_value = MagicMock(
        data=[
            {
                "chunk_id": "mock_chunk_uuid",
                "content": "Never gonna give you up",
                "start_time": 0.0,
                "end_time": 2.0,
                "chunk_type": "transcript",
                "image_url": None,
                "metadata": {},
                "combined_score": 1.95,
            }
        ]
    )
    mock_db.rpc.return_value = mock_rpc
    app.dependency_overrides[get_supabase] = lambda: mock_db

    try:
        response = client.post(
            "/api/v1/chat/query",
            json={"video_id": VALID_VIDEO_UUID, "message": "tell me about this video"},
        )

        assert response.status_code == 200
        res_data = response.json()
        assert "response" in res_data
        assert "sources" in res_data
        assert len(res_data["sources"]) == 1
        assert res_data["sources"][0]["content"] == "Never gonna give you up"

        mock_db.rpc.assert_called_once_with(
            "hybrid_search",
            {
                "query_text": "tell me about this video",
                "query_embedding": mock_db.rpc.call_args[0][1]["query_embedding"],
                "target_video_id": VALID_VIDEO_UUID,
                "match_count": 5,
            },
        )
    finally:
        app.dependency_overrides.clear()


def test_chat_endpoint_no_results():
    mock_db = MagicMock()
    mock_rpc = MagicMock()
    mock_rpc.execute.return_value = MagicMock(data=[])
    mock_db.rpc.return_value = mock_rpc
    app.dependency_overrides[get_supabase] = lambda: mock_db

    try:
        response = client.post(
            "/api/v1/chat/query",
            json={"video_id": VALID_VIDEO_UUID, "message": "tell me about this video"},
        )

        assert response.status_code == 200
        res_data = response.json()
        assert "I couldn't find any indexed transcripts" in res_data["response"]
        assert res_data["sources"] == []
    finally:
        app.dependency_overrides.clear()


def test_chat_endpoint_invalid_uuid_returns_demo_fallback():
    mock_db = MagicMock()
    app.dependency_overrides[get_supabase] = lambda: mock_db
    try:
        response = client.post(
            "/api/v1/chat/query",
            json={"video_id": "mock-id-1", "message": "hello"},
        )
        assert response.status_code == 200
        data = response.json()
        assert "interactive demo workspace" in data["response"]
        assert len(data["sources"]) == 1
        mock_db.rpc.assert_not_called()
    finally:
        app.dependency_overrides.clear()


def test_chat_workspace_multi_video_research():
    mock_db = MagicMock()
    mock_rpc = MagicMock()
    mock_rpc.execute.side_effect = [
        MagicMock(
            data=[
                {
                    "chunk_id": "chunk-a",
                    "video_id": VALID_VIDEO_UUID,
                    "video_title": "Lecture A",
                    "youtube_id": "aaaaaaaaaaa",
                    "content": "Microservices improve deployment independence.",
                    "start_time": 120.0,
                    "end_time": 135.0,
                    "chunk_type": "transcript",
                    "image_url": None,
                    "metadata": {},
                    "combined_score": 0.9,
                }
            ]
        ),
        MagicMock(
            data=[
                {
                    "chunk_id": "chunk-a",
                    "video_id": VALID_VIDEO_UUID,
                    "video_title": "Lecture A",
                    "youtube_id": "aaaaaaaaaaa",
                    "content": "Microservices improve deployment independence.",
                    "start_time": 120.0,
                    "end_time": 135.0,
                    "chunk_type": "transcript",
                    "image_url": None,
                    "metadata": {},
                    "combined_score": 0.95,
                },
                {
                    "chunk_id": "chunk-b",
                    "video_id": SECOND_VIDEO_UUID,
                    "video_title": "Lecture B",
                    "youtube_id": "bbbbbbbbbbb",
                    "content": "Monoliths reduce operational overhead early on.",
                    "start_time": 45.0,
                    "end_time": 60.0,
                    "chunk_type": "transcript",
                    "image_url": None,
                    "metadata": {},
                    "combined_score": 0.85,
                },
            ]
        ),
    ]
    mock_db.rpc.return_value = mock_rpc
    app.dependency_overrides[get_supabase] = lambda: mock_db

    try:
        response = client.post(
            "/api/v1/chat/query",
            json={
                "video_ids": [VALID_VIDEO_UUID, SECOND_VIDEO_UUID],
                "message": "Compare microservices vs monoliths",
            },
        )
        assert response.status_code == 200
        data = response.json()
        assert len(data["research_queries"]) == 2
        assert mock_db.rpc.call_count == 2
        assert mock_db.rpc.call_args_list[0][0][0] == "hybrid_search_workspace"
        # Deduplicated by chunk_id keeping highest score
        assert len(data["sources"]) == 2
        assert data["sources"][0]["chunk_id"] == "chunk-a"
        assert data["sources"][0]["combined_score"] == 0.95
    finally:
        app.dependency_overrides.clear()


def test_chat_workspace_rejects_more_than_ten_videos():
    mock_db = MagicMock()
    app.dependency_overrides[get_supabase] = lambda: mock_db
    too_many = [f"00000000-0000-0000-0000-{i:012d}" for i in range(1, 12)]
    try:
        response = client.post(
            "/api/v1/chat/query",
            json={"video_ids": too_many, "message": "Compare all"},
        )
        assert response.status_code == 400
        assert "at most 10" in response.json()["detail"]
    finally:
        app.dependency_overrides.clear()


def test_is_gemini_quota_error():
    class FakeStatusError(Exception):
        status_code = 429

    class FakeAttrError(Exception):
        code = 403

    assert is_gemini_quota_error(FakeStatusError("limit")) is True
    assert is_gemini_quota_error(FakeAttrError("denied")) is True
    assert is_gemini_quota_error(RuntimeError("RESOURCE_EXHAUSTED")) is True
    assert is_gemini_quota_error(RuntimeError("invalid API_KEY")) is True
    assert is_gemini_quota_error(RuntimeError("unrelated network timeout")) is False
