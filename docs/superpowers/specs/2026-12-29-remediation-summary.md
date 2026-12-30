# TubeRAG Full-Stack Remediation Summary (2026-12-29)

This document summarizes the four-checkpoint remediation addressing the multi-lens code, security, architecture, and UI/a11y review.

## Checkpoint 1 — P0 Security & Bug Fixes (`2f300c5`)
- **C1 (XSS):** Replaced `document.write()` print windows in `StudyStudio.tsx` with React-rendered `@media print` layouts (`globals.css`).
- **C2 (Frame Extraction Crash):** Fixed `slide_analysis.is_slide` → `slide_analysis.contains_new_content` and `0.95` SSIM deduplication threshold in `webhook.py`; strengthened `test_frames.py` to assert `visual_frame` chunk inserts and reject non-new slides.
- **C3 (RLS):** Added Alembic migration `e1a9b4c2d810_enable_rls_policies.py` enabling Row Level Security on `videos`, `playlists`, `playlist_videos`, and `video_chunks` with read-only client policies (`video_chunks` server-only).
- **C4 (BYOK, SSRF & Sentry):** Removed plaintext `sessionStorage` API key persistence in `DashboardClient.tsx` (in-memory only); hardened `resolve_backend_url` against `X-Forwarded-Host`/`X-Forwarded-Proto` spoofing; disabled Sentry under `pytest`/`test`, set `send_default_pii=False`, lowered prod `tracesSampleRate` to `0.1`, and scrubbed `X-Gemini-API-Key` headers in both backend and frontend Sentry configs.
- **C5 (`delete_video`):** Validated `video_id` as `uuid.UUID`, removed PostgREST `.or_()` string interpolation, and stopped swallowing `HTTPException(400)`.
- **C6 (`CustomMarkdown`):** Fixed `visual_frame` slide hover matching, added viewport clamping + `loading="lazy"`, fenced code blocks, inline code, tables, ordered/unordered lists, italics, safe `http`/`https` link validation, and cross-video citation badges.
- **C7 (State & Memory Hygiene):** Reset `ChatPanel` and `StudyStudio` state on `videoId` switch, aborted in-flight chat requests, cancelled audio/SpeechSynthesis, and revoked `ObjectURL`s on replace/unmount/download.
- **Frontend Test Runner:** Switched to in-process `node:test` + `module.registerHooks` + `happy-dom` (`scripts/test-register.mjs`, `scripts/run-tests.mjs`) to run reliably without Vitest worker-startup timeouts.

## Checkpoint 2 — Backend Serverless, Quality & Spec Parity (`141682f`)
- **Serverless Compliance:** Removed all `BackgroundTasks`, startup `threading.Thread`, cold-start YouTube HTTP scraping, and library `sys.exit(1)`. Added `scripts/seed_defaults.py` for explicit seeding, `QSTASH_URL` support, typed `ProcessVideoWebhookRequest`, and `anyio.to_thread.run_sync` offloading in `process_video_webhook`.
- **Ingestion Quality:** Added `app/core/constants.py`, fetched/stored real `channel_name`/`duration`/`thumbnail_url`, cleared stale chunks on re-ingest, batched transcript inserts (50/batch), populated required chunk metadata (`video_id`, `workspace_id`, `channel_name`, `start_time`, `end_time`), and isolated `get_embedding()` RNG with SHA-256.
- **DRY Notebook Service:** Extracted `app/services/notebook_service.py` with bounded transcript prompt budget (`80_000` chars), `429 GEMINI_API_KEY_REQUIRED` enforcement, parallel TTS synthesis (`ThreadPoolExecutor`), and stdlib `wave` WAV muxing.
- **Multi-Video Workspace RAG:** Added migration `f4b7c9d1e230_add_workspace_hybrid_search.py`, `/api/v1/workspaces` CRUD (10-video cap), research query planner, parallel `hybrid_search_workspace` retrieval, deduplication, and cross-video synthesis citing `[VideoTitle @ MM:SS](cite:video:<video_id>:<seconds>)`.
- **Tests:** Expanded backend suite from 12 to 42 passing tests covering `notebook`, `workspaces`, QStash signatures, `delete_video`, `resolve_backend_url`, `parse_manual_transcript`, RNG isolation, and multi-video RAG.

## Checkpoint 3 — Frontend Design System, UI/a11y & Decomposition (`bfec831`)
- **Tailwind v3 Alignment:** Pinned `next@16.4.6` & `@react-three/fiber@^9.6.1`, removed `@radix-ui/react-direction`, `tw-animate-css`, and `vitest`; set `tsconfig.json` `target: "ES2022"`; consolidated HSL tokens, pure CSS animations, safe-area helpers, and `prefers-reduced-motion` in `globals.css`; registered semantic tokens and Base UI `data-*` variants in `tailwind.config.js`; switched `ui/direction.tsx` to `@base-ui/react/direction-provider` and `app/layout.tsx` to `next/font/google` (`Inter`, `Caveat`, `Aref_Ruqaa`).
- **Hygiene & Accessibility:** Eliminated all 34+ invalid Tailwind shades/`text-md`/`z-45`/v4-only classes and `as any` casts in `crypto.ts`/`VideoPlayer.tsx`; replaced emoji UI icons with Lucide icons; fixed `matchMedia` resize handling, tracked toast timer + `aria-live`, RTL share dropdown (`end-0`, outside-click/Escape), Rachel/Liam speaker styling + working `SpeechSynthesis` fallback, `MatrixCanvas` `frameloop="demand"` & Y-drift fix, light-mode surfaces, `<DialogTitle>`/`<DialogDescription>`, `>=44px` mobile targets, `min-w-[110px]` StudyStudio mobile tabs, and keyboard-accessible fullscreen mindmap leaves.
- **Decomposition & Tests:** Split `StudyStudio.tsx` into `studystudio/*` (single shared `MindmapSvg`) and `DashboardClient.tsx` into `dashboard/*`; wired workspace multi-video RAG UI and cross-video seeking; deduplicated `app/[locale]/not-found.tsx`; added `crypto.test.ts` (8/8 total frontend tests passing).

## Checkpoint 4 — CI/CD, Git Hooks & Docs
- Added `.github/workflows/ci.yml` for backend (Ruff lint/format + Pytest) and frontend (Biome + `tsc --noEmit` + tests + `next build`).
- Added LF-formatted `frontend/.husky/pre-commit` running `lint-staged` (Biome) for staged frontend files and Ruff check/format for staged backend Python files.
- Aligned `AGENTS.md`, `README.md`, `backend/README.md`, and `frontend/README.md` with `/api/v1/*`, QStash-only serverless execution, RLS, workspace RAG, and testing workflows.
