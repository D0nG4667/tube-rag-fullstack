from unittest.mock import MagicMock

from fastapi.testclient import TestClient

from app.core.database import get_supabase
from app.main import app

client = TestClient(app)

WS_UUID = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"
VID_UUID = "11111111-1111-1111-1111-111111111111"


def test_list_workspaces():
    mock_db = MagicMock()
    playlists_table = MagicMock()
    joins_table = MagicMock()

    playlists_table.select.return_value.order.return_value.execute.return_value = (
        MagicMock(
            data=[
                {
                    "id": WS_UUID,
                    "name": "Distributed Systems",
                    "created_at": "2026-12-29T00:00:00Z",
                }
            ]
        )
    )
    joins_table.select.return_value.execute.return_value = MagicMock(
        data=[{"playlist_id": WS_UUID, "video_id": VID_UUID}]
    )
    mock_db.table.side_effect = lambda name: (
        playlists_table if name == "playlists" else joins_table
    )
    app.dependency_overrides[get_supabase] = lambda: mock_db

    try:
        res = client.get("/api/v1/workspaces")
        assert res.status_code == 200
        workspaces = res.json()["workspaces"]
        assert len(workspaces) == 1
        assert workspaces[0]["name"] == "Distributed Systems"
        assert workspaces[0]["video_ids"] == [VID_UUID]
    finally:
        app.dependency_overrides.clear()


def test_create_workspace():
    mock_db = MagicMock()
    mock_db.table.return_value.insert.return_value.execute.return_value = MagicMock(
        data=[{"id": WS_UUID, "name": "AI Lectures", "created_at": None}]
    )
    app.dependency_overrides[get_supabase] = lambda: mock_db
    try:
        res = client.post("/api/v1/workspaces", json={"name": "AI Lectures"})
        assert res.status_code == 201
        assert res.json()["id"] == WS_UUID
        assert res.json()["video_ids"] == []
    finally:
        app.dependency_overrides.clear()


def test_add_video_to_workspace_enforces_limit_of_ten():
    mock_db = MagicMock()
    playlists_table = MagicMock()
    videos_table = MagicMock()
    joins_table = MagicMock()

    playlists_table.select.return_value.eq.return_value.execute.return_value = (
        MagicMock(data=[{"id": WS_UUID}])
    )
    videos_table.select.return_value.eq.return_value.execute.return_value = MagicMock(
        data=[{"id": VID_UUID}]
    )
    joins_table.select.return_value.eq.return_value.execute.return_value = MagicMock(
        data=[{"video_id": f"00000000-0000-0000-0000-{i:012d}"} for i in range(1, 11)]
    )

    def router(name: str):
        if name == "playlists":
            return playlists_table
        if name == "videos":
            return videos_table
        return joins_table

    mock_db.table.side_effect = router
    app.dependency_overrides[get_supabase] = lambda: mock_db
    try:
        res = client.post(
            f"/api/v1/workspaces/{WS_UUID}/videos", json={"video_id": VID_UUID}
        )
        assert res.status_code == 400
        assert "more than 10" in res.json()["detail"]
    finally:
        app.dependency_overrides.clear()


def test_delete_workspace_success():
    mock_db = MagicMock()
    playlists_table = MagicMock()
    playlists_table.select.return_value.eq.return_value.execute.return_value = (
        MagicMock(data=[{"id": WS_UUID}])
    )
    playlists_table.delete.return_value.eq.return_value.execute.return_value = (
        MagicMock(data=[])
    )
    mock_db.table.return_value = playlists_table
    app.dependency_overrides[get_supabase] = lambda: mock_db
    try:
        res = client.delete(f"/api/v1/workspaces/{WS_UUID}")
        assert res.status_code == 200
        assert res.json()["status"] == "ok"
    finally:
        app.dependency_overrides.clear()
