from unittest.mock import patch

from fastapi.testclient import TestClient
from qstash.errors import SignatureError

from app.core.config import Settings, get_settings
from app.core.database import get_supabase
from app.main import app

client = TestClient(app)


def test_webhook_rejects_missing_signature_in_prod():
    prod_settings = Settings(
        ENVIRONMENT="production",
        BACKEND_URL="https://api.example.com",
        QSTASH_CURRENT_SIGNING_KEY="cur_key",
        QSTASH_NEXT_SIGNING_KEY="next_key",
    )
    app.dependency_overrides[get_settings] = lambda: prod_settings
    app.dependency_overrides[get_supabase] = lambda: object()
    try:
        res = client.post(
            "/api/v1/internal/process-video",
            json={"video_id": "v1", "step": "transcribe", "offset": 0.0},
        )
        assert res.status_code == 401
        assert "missing" in res.json()["detail"].lower()
    finally:
        app.dependency_overrides.clear()


def test_webhook_rejects_invalid_signature():
    prod_settings = Settings(
        ENVIRONMENT="production",
        BACKEND_URL="https://api.example.com",
        QSTASH_CURRENT_SIGNING_KEY="cur_key",
        QSTASH_NEXT_SIGNING_KEY="next_key",
    )
    app.dependency_overrides[get_settings] = lambda: prod_settings
    app.dependency_overrides[get_supabase] = lambda: object()
    try:
        with patch("app.api.v1.webhook.Receiver") as mock_receiver:
            mock_receiver.return_value.verify.side_effect = SignatureError("bad sig")
            res = client.post(
                "/api/v1/internal/process-video",
                headers={"Upstash-Signature": "invalid"},
                json={"video_id": "v1", "step": "transcribe", "offset": 0.0},
            )
            assert res.status_code == 401
            assert "invalid signature" in res.json()["detail"].lower()
    finally:
        app.dependency_overrides.clear()


def test_webhook_accepts_valid_signature():
    prod_settings = Settings(
        ENVIRONMENT="production",
        BACKEND_URL="https://api.example.com",
        QSTASH_CURRENT_SIGNING_KEY="cur_key",
        QSTASH_NEXT_SIGNING_KEY="next_key",
    )
    app.dependency_overrides[get_settings] = lambda: prod_settings
    app.dependency_overrides[get_supabase] = lambda: object()
    try:
        with patch("app.api.v1.webhook.Receiver") as mock_receiver:
            with patch(
                "app.api.v1.webhook.process_video_task",
                return_value={"status": "ok"},
            ):
                res = client.post(
                    "/api/v1/internal/process-video",
                    headers={"Upstash-Signature": "valid-sig"},
                    json={"video_id": "v1", "step": "transcribe", "offset": 0.0},
                )
                assert res.status_code == 200
                assert res.json() == {"status": "ok"}
                mock_receiver.return_value.verify.assert_called_once()
    finally:
        app.dependency_overrides.clear()


def test_webhook_allows_local_bypass_without_signing_key():
    local_settings = Settings(
        ENVIRONMENT="local",
        BACKEND_URL="http://localhost:8000",
        QSTASH_CURRENT_SIGNING_KEY="",
    )
    app.dependency_overrides[get_settings] = lambda: local_settings
    app.dependency_overrides[get_supabase] = lambda: object()
    try:
        with patch(
            "app.api.v1.webhook.process_video_task",
            return_value={"status": "ok"},
        ):
            res = client.post(
                "/api/v1/internal/process-video",
                json={"video_id": "v1", "step": "transcribe", "offset": 0.0},
            )
            assert res.status_code == 200
            assert res.json() == {"status": "ok"}
    finally:
        app.dependency_overrides.clear()
