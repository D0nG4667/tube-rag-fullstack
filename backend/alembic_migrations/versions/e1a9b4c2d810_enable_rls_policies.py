"""enable_rls_policies

Revision ID: e1a9b4c2d810
Revises: ad91d2eef70b
Create Date: 2026-12-29 21:15:00.000000

"""

from collections.abc import Sequence

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "e1a9b4c2d810"
down_revision: str | Sequence[str] | None = "ad91d2eef70b"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Enable Row Level Security on all public tables with least-privilege policies."""
    op.execute("""
    -- Enable Row Level Security across all application tables
    alter table if exists public.videos enable row level security;
    alter table if exists public.playlists enable row level security;
    alter table if exists public.playlist_videos enable row level security;
    alter table if exists public.video_chunks enable row level security;

    -- Grant least-privilege read-only policies for browser Realtime/UI when Supabase roles exist.
    -- All writes (INSERT/UPDATE/DELETE) are denied to anon/authenticated and routed through
    -- the FastAPI backend using the service_role key. video_chunks stays server-only.
    do $$
    begin
        if exists (select 1 from pg_roles where rolname = 'anon')
           and exists (select 1 from pg_roles where rolname = 'authenticated') then
            drop policy if exists "videos_public_read" on public.videos;
            create policy "videos_public_read"
                on public.videos
                for select
                to anon, authenticated
                using (true);

            drop policy if exists "playlists_public_read" on public.playlists;
            create policy "playlists_public_read"
                on public.playlists
                for select
                to anon, authenticated
                using (true);

            drop policy if exists "playlist_videos_public_read" on public.playlist_videos;
            create policy "playlist_videos_public_read"
                on public.playlist_videos
                for select
                to anon, authenticated
                using (true);

            drop policy if exists "video_chunks_public_read" on public.video_chunks;
        end if;
    end $$;
    """)


def downgrade() -> None:
    """Revert RLS policies and disable RLS."""
    op.execute("""
    drop policy if exists "videos_public_read" on public.videos;
    drop policy if exists "playlists_public_read" on public.playlists;
    drop policy if exists "playlist_videos_public_read" on public.playlist_videos;
    drop policy if exists "video_chunks_public_read" on public.video_chunks;

    alter table if exists public.videos disable row level security;
    alter table if exists public.playlists disable row level security;
    alter table if exists public.playlist_videos disable row level security;
    alter table if exists public.video_chunks disable row level security;
    """)
