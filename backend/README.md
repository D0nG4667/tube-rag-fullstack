# TubeRAG Backend API

A high-performance FastAPI server optimized for serverless deployments (such as FastAPI Cloud) running parallel video ingestion pipelines and chat RAG services.

---

## Technical Stack

* **API Engine:** FastAPI (Python 3.12+)
* **Database & Vector Engine:** Supabase (pgvector & RPC hybrid search matchers)
* **Message Queue & Hook Trigger:** Upstash QStash (Serverless HTTP Queue)
* **Transcription Fallback:** OpenAI Whisper API / Gemini Multimodal API

---

## Core Capabilities

1. **Serverless QStash Dispatch (No BackgroundTasks):**
   * Dispatches all ingestion stages (`transcribe` and `extract_frames`) exclusively via Upstash QStash (`POST /api/v1/ingest` -> `POST /api/v1/internal/process-video`), supporting `QSTASH_URL` for local QStash dev servers.
   * Offloads synchronous work in `process_video_webhook` via `anyio.to_thread.run_sync` so the event loop is never blocked.
   * Enforces strict `BACKEND_URL` validation (no trusting spoofed `X-Forwarded-Host`/`X-Forwarded-Proto`) and requires `QSTASH_TOKEN` outside local/test environments.
2. **Multi-Video Workspace RAG & Hybrid Search RPC:**
   * Supports workspace/playlist CRUD (`/api/v1/workspaces`, capped at 10 videos) and cross-video research queries (`POST /api/v1/chat/query` and SSE streaming `POST /api/v1/chat/stream` with `workspace_id` or `video_ids`).
   * Combines pgvector cosine similarity with PostgreSQL GIN Full-Text Search using Reciprocal Rank Fusion (`hybrid_search` and `hybrid_search_workspace`).
   * Stores required chunk metadata (`video_id`, `workspace_id`, `channel_name`, `start_time`, `end_time`) and inserts transcript chunks in batches of 50.
3. **DRY StudyStudio Notebook Service:**
   * Centralizes prompt budget truncation (`MAX_TRANSCRIPT_CHARS`), `429 GEMINI_API_KEY_REQUIRED` enforcement, parallel Gemini TTS synthesis (`ThreadPoolExecutor`), and stdlib `wave` WAV muxing inside `app/services/notebook_service.py`.

---

## Database Migrations, RLS & Seeding

Database schema and policies are managed via **Alembic in Raw SQL mode** and executed via standalone CLI scripts (never during serverless worker boot):

1. **Run Migrations:**
   ```bash
   uv run python -m scripts.run_migrations
   ```
   Current migration chain: `init_schema` -> `fix_hybrid_search_ambiguity` -> `enable_rls_policies` -> `add_workspace_hybrid_search`.
2. **Seed Default Catalog Videos & Demo Chunks:**
   ```bash
   uv run python -m scripts.seed_defaults
   ```
3. **Row Level Security (RLS):**
   * Enabled across `videos`, `playlists`, `playlist_videos`, and `video_chunks`.
   * Browser clients (`anon`/`authenticated`) receive least-privilege `SELECT`-only access on `videos`, `playlists`, and `playlist_videos`; `video_chunks` is server-only and all writes execute through FastAPI's `service_role` key.
4. **Automatic Safety Backups:** Before online migrations run, Alembic writes a timestamped JSON backup to `backend/migrations_backups/`. Restore with:
   ```bash
   uv run python -m scripts.restore_from_backup
   ```
5. **Creating new migrations:**
   ```bash
   uv run alembic revision -m "add_my_new_column"
   ```

---

## Environment Variables

Create `.env` inside the `backend/` root folder:
```env
# Application Settings
ENVIRONMENT=local
BACKEND_URL=http://localhost:9000
ALLOW_ORIGINS=http://localhost:3000,http://127.0.0.1:3000,https://tube-rag.gabcares.xyz

# Supabase Credentials
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_KEY=your-supabase-key
DATABASE_URL=postgresql://postgres:password@db-host:5432/postgres

# Upstash QStash Serverless Credentials
QSTASH_TOKEN=your-qstash-token
QSTASH_CURRENT_SIGNING_KEY=your-signing-key
QSTASH_NEXT_SIGNING_KEY=your-signing-key

# Gemini API Key (Gemini 2.5 Flash / Embeddings)
GEMINI_API_KEY=your-gemini-key

# Supadata API Key (Platform fallback for reliable transcript extraction)
# SUPADATA_API_KEY=your-supadata-api-key

# Optional YouTube Proxy (Residential / Scraper proxy to bypass blocks)
# YOUTUBE_PROXY=http://user:pass@proxy.example.com:8080
```

---

## The Ingestion Pipeline & Fallbacks

To bypass YouTube's aggressive IP blocks in serverless cloud environments (like FastAPI Cloud), TubeRAG implements a **three-tiered ingestion strategy** for transcription:

1. **Tier 1 (Native Scraper):** Tries to fetch transcripts directly from YouTube for free. Supports configuring `YOUTUBE_PROXY` to route requests through residential proxies.
2. **Tier 2 (Supadata API Fallback):** If Tier 1 fails and `SUPADATA_API_KEY` is configured, it queries the Supadata API to scrape the transcript.
3. **Tier 3 (Local Audio Extraction):** If both fail, it fallback to extracting 10-minute audio chunks using `yt-dlp` (respecting `YOUTUBE_PROXY` if set) and transcribing them via the Gemini Multimodal API.

---

## Hybrid Search (RRF) Formulation

Reciprocal Rank Fusion (RRF) combines rankings from different search systems without requiring raw score normalization:

$$RRF\_Score(d) = \sum_{m \in M} \frac{1}{k + r_m(d)}$$

Where:
* $M$ is the set of retrieval modules (Vector distance and GIN Full-Text Search).
* $r_m(d)$ is the 1-indexed rank of chunk $d$ in the retrieval module $m$.
* $k$ is a constant (set to $60$) that prevents top-ranked items from overly dominating the final fusion order.

---

## Getting Started

1. **Initialize virtual environment & install packages:**
   ```bash
   uv sync
   ```

2. **Run migrations (Manual):**
   ```bash
   uv run python -m scripts.run_migrations
   ```

3. **Start local API server:**
   ```bash
   uv run uvicorn app.main:app --host 127.0.0.1 --port 9000 --reload
   ```

4. **Verify unit test suite:**
   ```bash
   uv run pytest
   ```

5. **Format and lint checks:**
   ```bash
   uv run ruff check .
   uv run ruff format .
   ```
