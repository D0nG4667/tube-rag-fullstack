# TubeRAG Monorepo

TubeRAG is a production-ready, slide-aware AI video search and chat copilot application. It combines a high-fidelity 3D visual interface (inspired by Emergent.sh and Apple's premium interactive shells) with an advanced serverless FastAPI retrieval-augmented generation (RAG) backend utilizing Supabase pgvector and Upstash QStash.

---

## Workspace Architecture

```mermaid
graph TD
    User["Client Browser"]
    FE["/frontend (Next.js 16 App Router)"]
    BE["/backend (FastAPI Cloud)"]
    DB["Supabase pgvector DB"]
    QS["Upstash QStash (Serverless Queue)"]

    User <-->|WebGL / HTML UI| FE
    FE <-->|REST / Chat RAG APIs| BE
    BE <-->|pgvector retrieval & storage| DB
    BE <-->|QStash Webhooks| QS
```

The codebase is organized as a monorepo containing two distinct root packages:
* **`/frontend`**: Implements the premium WebGL and DOM layering client app. Powered by React Three Fiber, GSAP, Tailwind CSS v3, and Base UI / shadcn tokens.
* **`/backend`**: Implements the serverless API layer. Powered by FastAPI, Supabase pgvector (with Row Level Security), and Upstash QStash.

---

## Core Features

1. **Demand-Driven 3D Parallax Canvas:** The background renders a `frameloop="demand"` 3D semantic node matrix with GSAP focus zoom transitions, respecting `prefers-reduced-motion`.
2. **Serverless QStash Ingestion Queue:** All asynchronous ingestion jobs are dispatched exclusively via Upstash QStash (`QSTASH_URL` supported for local QStash dev servers) — no `BackgroundTasks`, Celery, Redis, or startup daemon threads.
3. **Single-Video & Multi-Video Workspace RAG:**
   * Generates a hypothetical technical answer (HyDE) for single-video queries and decomposes cross-video synthesis queries (up to 10 videos per workspace) into parallel research vectors.
   * Executes hybrid semantic/full-text search (`hybrid_search` / `hybrid_search_workspace`) against Supabase pgvector with Reciprocal Rank Fusion (RRF), streaming answers token-by-token over Server-Sent Events (`POST /api/v1/chat/stream`) with automatic buffered fallback (`POST /api/v1/chat/query`).
   * Renders interactive playback and cross-video citations (`[VideoTitle @ MM:SS]`), code blocks, tables, and accessible hover/focus/tap `visual_frame` slide previews.
4. **Client-Side Cryptography (BYOK):** Secures user Gemini API keys with client-side AES-GCM + PBKDF2 in `localStorage`. Decrypted keys live strictly in React memory (never `sessionStorage`), are scrubbed from Sentry events, and are sent on demand via `X-Gemini-API-Key`.
5. **Resizable 3-Column Studio Layout:** Incorporates a workspace/video drawer (left), video player & chat console (center), and StudyStudio (right), with responsive mobile tabs and accessible dialog/keyboard support.
6. **StudyStudio Outlines, Podcasts, Mindmaps & Notes:**
   * Generates structured outlines, alternating Rachel/Liam podcast scripts (`gemini-3.1-flash-tts-preview` with `gemini-2.5-flash-preview-tts` and browser `SpeechSynthesis` fallback), keyboard-accessible SVG mindmaps, and ruled-paper study notes.
   * Exports and prints safely via React-rendered `@media print` (no `document.write()`).
7. **Least-Privilege Security & CI/CD:** RLS enabled across all tables (read-only client access on `videos`/`playlists`/`playlist_videos`, server-only `video_chunks`), GitHub Actions CI (`.github/workflows/ci.yml`), and Husky + `lint-staged` pre-commit checks covering Biome and Ruff.


---

## Quick Start

### Prerequisites
* [Node.js](https://nodejs.org/) (v18+ recommended)
* [pnpm](https://pnpm.io/)
* [Python 3.12](https://www.python.org/)
* [uv](https://github.com/astral-sh/uv) (recommended Python package installer)
* [FFmpeg](https://ffmpeg.org/) (required on PATH for local audio extraction fallback, if `yt-dlp` is used)

### Setup & Installation

1. **Clone the repository:**
   ```bash
   git clone <repository-url>
   cd tube-rag-fullstack
   ```

2. **Setup Backend Environment:**
   Refer to [backend/README.md](backend/README.md) for details.
   ```bash
   cd backend
   uv venv
   # Install dependencies
   uv sync
   # Copy environment variables
   cp .env.example .env
   ```

3. **Setup Frontend Environment:**
   Refer to [frontend/README.md](frontend/README.md) for details.
   ```bash
   cd ../frontend
   pnpm install
   # Copy environment variables
   cp .env.example .env.local
   ```

---
## 📄 License

This project is licensed under the **Creative Commons Attribution-NonCommercial 4.0 International License**.

This project is licensed under the Creative Commons Attribution-NonCommercial 4.0 International License - see the [LICENSE](LICENSE) file for details.

You are free to:
- **Share** — copy and redistribute the material in any medium or format
- **Adapt** — remix, transform, and build upon the material

Under the following terms:
- **Attribution** — You must give appropriate credit, provide a link to the license, and indicate if changes were made.
- **NonCommercial** — You may not use the material for commercial purposes.

For more details, see the [LICENSE](LICENSE) file.

### **📩 Commercial Inquiries**

For commercial licensing, custom implementations, or collaboration opportunities, please contact the author.

<br>
<hr>
<p align="center">
  <b>Made with ❤️ by <a href="https://linkedin.com/in/dr-gabriel-okundaye" target="_blank">Gabriel Okundaye - TubeRAG</a></b>
  <br>
  🌐 <a href="https://gabcares.xyz" target="_blank">gabcares.xyz</a> &nbsp;|&nbsp; 🐙 <a href="https://github.com/D0nG4667" target="_blank">GitHub</a>
</p>

