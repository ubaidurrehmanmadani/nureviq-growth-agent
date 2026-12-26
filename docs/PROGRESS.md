# Development Progress

## Milestone 1 — Architecture & Shared Types
- Completed `shared/types.ts` defining relational entities, campaign options, workflow states, replan comparisons, and auditable agent traces.
- Configured Tailwind v4 design tokens (`Plus Jakarta Sans`, `Public Sans`, `JetBrains Mono`, navy/white/blue/teal palette).

## Milestone 2 — Synthetic Linked Datasets
- Implemented deterministic PRNG generator (`scripts/generateData.ts`, seed `20261226`).
- Generated `data/merchants.json` (3), `data/customers.json` (120), `data/offers.json` (9), `data/transactions.json` (668), `data/campaigns.json` (3), and `data/daily_context.json` (86 days).
- Verified weekend revenue dropped **-21.3%** Oct→Nov (PKR 444,433 → PKR 349,964), with clear-weather November weekends dropping comparably due to expired Oct 31 weekend bundles.

## Milestone 3 — Deterministic Engines & Gemini Agent Backend
- Built `server/analytics.ts`, `server/segmentation.ts`, `server/planner.ts`, `server/dataStore.ts`.
- Built dual-mode `server/aiClient.ts` (Gemini API key & Vertex AI ADC) and `server/agent.ts` using `ai.interactions.create` stateless tool replay with 8 registered tools.
- Wired Zod-validated Express endpoints in `server.ts`.

## Milestone 4 — Automated Tests
- Authored `tests/neurovic.test.ts` covering 9 test suites.
- Executed `npm test`: **9 passed, 0 failed**.

## Milestone 5 — Enterprise SaaS Frontend
- Implemented all 9 views inside `src/App.tsx`: Overview, AI Growth Agent, Merchants, Customer Segments, Sales Analytics, Campaign Planner, Approval Center, Agent Activity, and Test Scenarios.

## Milestone 6 — Google Cloud Run Production Readiness & 502 Fix
- Fixed AI Studio preview Vertex AI collision (`server/aiClient.ts`) so `NODE_ENV !== "production"` stays on `GEMINI_API_KEY` even when Cloud Run Vertex AI secrets are pre-staged.
- Switched default model to `gemini-3.5-flash-lite` (verified supported on Vertex AI `global` with function calling; ~15–23× faster than `gemini-helium` in benchmark tests).
- Hardened `server/agent.ts`, `server/dataStore.ts`, and `server.ts` with per-turn timeouts, retry/backoff, unique atomic temp files, structured logging, security headers (`nosniff`, `Referrer-Policy`, `x-powered-by` disabled), and graceful `SIGTERM`/`SIGINT` shutdown.
- Added multi-stage non-root `Dockerfile`, `.dockerignore`, `.env.production.example`, and hardened `.gitignore` for clean source-code export without secrets.
- Updated `README.md`, `docs/DEPLOYMENT.md`, and `docs/TEST_RESULTS.md`.

## Known Limitations & Remaining Tasks
- **Live Cloud Run deployment:** Not executed automatically (no paid services enabled); deploy manually using `docs/DEPLOYMENT.md`.
- **Persistence backend:** Uses local JSON files (`data/workflow_campaigns.json`, `data/agent_runs.json`) suitable for single-instance demos (`--max-instances=1`); multi-instance Cloud Run autoscaling should attach Firestore or Cloud SQL in future iterations.
- **Authentication:** Single-tenant demo workspace without user RBAC login; add Firebase Auth / Google Workspace SSO before multi-merchant production rollout.
