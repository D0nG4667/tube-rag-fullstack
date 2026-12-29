"""add_workspace_hybrid_search

Revision ID: f4b7c9d1e230
Revises: e1a9b4c2d810
Create Date: 2026-12-29 21:45:00.000000

"""

from collections.abc import Sequence

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "f4b7c9d1e230"
down_revision: str | Sequence[str] | None = "e1a9b4c2d810"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Create hybrid_search_workspace RPC for multi-video cross-document RAG."""
    op.execute("""
    drop function if exists public.hybrid_search_workspace(text, vector, uuid[], int, int);

    create or replace function public.hybrid_search_workspace(
        query_text text,
        query_embedding vector,
        target_video_ids uuid[],
        match_count int,
        rrf_k int default 60
    )
    returns table (
        chunk_id uuid,
        video_id uuid,
        video_title text,
        youtube_id varchar(255),
        content text,
        start_time double precision,
        end_time double precision,
        chunk_type varchar(50),
        image_url text,
        metadata jsonb,
        combined_score double precision
    )
    language plpgsql
    as $$
    begin
        return query
        with filtered_chunks as materialized (
            select
                vc.id,
                vc.video_id,
                v.title as video_title,
                v.youtube_id,
                vc.content,
                vc.embedding,
                vc.fts_content,
                vc.start_time,
                vc.end_time,
                vc.chunk_type,
                vc.image_url,
                vc.metadata
            from public.video_chunks vc
            join public.videos v on v.id = vc.video_id
            where vc.video_id = any(target_video_ids)
        ),
        vector_search as (
            select
                id,
                row_number() over (order by embedding <=> query_embedding) as rank
            from filtered_chunks
            limit match_count * 2
        ),
        fts_search as (
            select
                id,
                row_number() over (order by ts_rank_cd(fts_content, plainto_tsquery('english', query_text)) desc) as rank
            from filtered_chunks
            where fts_content @@ plainto_tsquery('english', query_text)
            limit match_count * 2
        )
        select
            vc.id as chunk_id,
            vc.video_id,
            vc.video_title,
            vc.youtube_id,
            vc.content,
            vc.start_time,
            vc.end_time,
            vc.chunk_type,
            vc.image_url,
            vc.metadata,
            (coalesce(1.0 / (rrf_k + vs.rank), 0.0) + coalesce(1.0 / (rrf_k + fs.rank), 0.0))::double precision as combined_score
        from filtered_chunks vc
        left join vector_search vs on vc.id = vs.id
        left join fts_search fs on vc.id = fs.id
        where vs.id is not null or fs.id is not null
        order by combined_score desc
        limit match_count;
    end;
    $$;
    """)


def downgrade() -> None:
    """Drop hybrid_search_workspace RPC."""
    op.execute("""
    drop function if exists public.hybrid_search_workspace(text, vector, uuid[], int, int);
    """)
