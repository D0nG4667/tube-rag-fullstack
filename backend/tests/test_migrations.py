import os
from pathlib import Path


def test_migration_sql_exists():
    versions_dir = Path(__file__).parent.parent / "alembic_migrations" / "versions"
    assert versions_dir.exists()

    migration_files = [
        f for f in os.listdir(versions_dir) if f.endswith("_init_schema.py")
    ]
    assert len(migration_files) == 1

    py_content = (versions_dir / migration_files[0]).read_text(encoding="utf-8")
    assert "create table if not exists public.videos" in py_content
    assert "create table if not exists public.playlists" in py_content
    assert "create table if not exists public.playlist_videos" in py_content
    assert "create table if not exists public.video_chunks" in py_content
    assert "hybrid_search" in py_content


def test_rls_migration_enables_least_privilege_policies():
    versions_dir = Path(__file__).parent.parent / "alembic_migrations" / "versions"
    rls_files = [
        f for f in os.listdir(versions_dir) if f.endswith("_enable_rls_policies.py")
    ]
    assert len(rls_files) == 1

    content = (versions_dir / rls_files[0]).read_text(encoding="utf-8")
    assert 'down_revision: str | Sequence[str] | None = "ad91d2eef70b"' in content
    for table in ("videos", "playlists", "playlist_videos", "video_chunks"):
        assert (
            f"alter table if exists public.{table} enable row level security;"
            in content
        )
    assert "for select" in content
    lowered = content.lower()
    assert "for insert" not in lowered
    assert "for update" not in lowered
    assert "for delete" not in lowered
    assert "for all" not in lowered
    assert "create policy" in lowered
    assert "on public.video_chunks" in lowered
    assert 'create policy "video_chunks' not in lowered


def test_workspace_hybrid_search_migration_exists_and_chains():
    versions_dir = Path(__file__).parent.parent / "alembic_migrations" / "versions"
    ws_files = [
        f
        for f in os.listdir(versions_dir)
        if f.endswith("_add_workspace_hybrid_search.py")
    ]
    assert len(ws_files) == 1

    content = (versions_dir / ws_files[0]).read_text(encoding="utf-8")
    assert 'down_revision: str | Sequence[str] | None = "e1a9b4c2d810"' in content
    assert "public.hybrid_search_workspace" in content
    assert "target_video_ids uuid[]" in content
    assert "video_title text" in content
