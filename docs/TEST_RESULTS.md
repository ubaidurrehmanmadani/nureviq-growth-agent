# Test Results

Executed on Node.js `v22.24.0` against the live Express server through the Nginx reverse proxy (`http://127.0.0.1:8080`).

## HTTP 502 Investigation & Root Causes Identified

1. **Vertex AI vs. Preview Environment Collision (`server/aiClient.ts`):**
   - Inspection of the running dev server environment (`PID 1255`) confirmed that `GOOGLE_GENAI_USE_ENTERPRISE=1`, `GOOGLE_CLOUD_PROJECT=neurovic-ai-growth-agent`, and `GOOGLE_CLOUD_LOCATION=global` are staged in AI Studio Secrets alongside `GEMINI_API_KEY`.
   - Accepting `GOOGLE_GENAI_USE_ENTERPRISE=1` unconditionally in preview mode switched the server to Vertex AI without Application Default Credentials, failing immediately with HTTP 503 (`AI_AUTH_ERROR`).
   - **Fix:** `shouldUseVertexAi()` now keeps `NODE_ENV !== "production"` on `GEMINI_API_KEY` automatically (unless `GOOGLE_GENAI_ALLOW_VERTEX_IN_DEV=true`), while preserving full Vertex AI ADC support for Cloud Run (`NODE_ENV=production`). A separate `.env.production.example` documents the Cloud Run config.

2. **Model Latency & Gateway Timeout Risk (`server/aiClient.ts`, `server/agent.ts`):**
   - Real benchmarks against the live Gemini API measured:
     - `gemini-helium` (`minimal`): **18,570 – 23,506 ms** for a single trivial prompt; **20,121 – 22,588 ms** for 2-turn tool runs.
     - `gemini-3.5-flash-lite` (`minimal`): **1,484 ms**; (`low`): **790 ms** (~15–23× faster).
   - **Fix:** Defaulted `DEFAULT_GEMINI_MODEL` to `gemini-3.5-flash-lite` (overridable via `GEMINI_MODEL`), added per-turn timeouts (`22s`), total request deadline (`55s`), one retry with backoff on transient `429`/`500`/`502`/`503`/`504`/network failures, safe `function_call.arguments` parsing, fallback text extraction from `model_output` steps, and a final tool-free synthesis turn.

3. **Concurrent JSON Write Race & Express Error Handling (`server/dataStore.ts`, `server.ts`, `src/utils/format.ts`):**
   - Concurrent agent calls previously shared the same `agent_runs.json.tmp` path; fixed using unique per-write temp files (`${filePath}.${pid}.${uuid}.tmp`).
   - Added structured `/api/agent/run` error logging, typed `AgentExecutionError` HTTP status mapping, JSON 404 handler for `/api/*`, global Express error middleware, unhandled rejection guards, and proxy-safe 502/504 error parsing in `apiFetch`.

## Unit & Integration Tests (`npm test`)

- **Total tests:** 9 · **Passed:** 9 · **Failed:** 0

| Test Case | Status |
| --- | --- |
| Dataset integrity: relational counts and referential IDs | PASS |
| Sales calculations match raw transaction sums | PASS |
| Customer segmentation covers required segments with measurable rules | PASS |
| Weekend diagnosis identifies offer expiry cause, rejects weather, flags missing data | PASS |
| Campaign comparison produces two feasible options within budget | PASS |
| Dynamic replanning: budget cut PKR 50k → PKR 40k and Salon max discount 15% | PASS |
| Merchant discount restrictions and minimum profit margin enforcement | PASS |
| Infeasible scenario explains why no solution exists | PASS |
| Human approval workflow: Draft → Awaiting Approval → Approved / Rejected | PASS |

## Live End-to-End Tests (`http://127.0.0.1:8080`)

| Check | HTTP Status | Latency | Tools Invoked / Outcome |
| --- | --- | --- | --- |
| `GET /api/health` | 200 | — | `aiProvider: gemini-api`, `model: gemini-3.5-flash-lite`, `aiConfigured: true`, `vertexEnvPresent: true` |
| `POST /api/agent/run` (Diagnosis) | 200 | 11,681 ms | `diagnose_weekend_sales`, `segment_customers` · 3,116 chars · addresses weather confounder |
| `POST /api/agent/run` (Concurrent Replan) | 200 | 7,120 ms | `replan_for_constraints` · no write race |
| `POST /api/agent/run` (Concurrent Plan) | 200 | 10,265 ms | `compare_campaign_options` · no write race |
| `POST /api/scenarios/replan` (PKR 40k, Salon ≤ 15%) | 200 | 25 ms | `feasible: true`, `allocatedBudgetPkr: 40000` |
| `POST /api/scenarios/replan` (Rest min margin 60%) | 200 | — | `feasible: false` (infeasible explained) |
| Approval Workflow E2E | 201 / 400 / 200 | — | `Draft` → blocked direct `Approved` (400) → `Awaiting Approval` → `Approved` |
| Error Guards (malformed JSON / missing `/api/*`) | 400 / 404 | — | Structured JSON errors (no HTML/502 fallback) |

## Remaining Untested Areas

- Production Cloud Run Vertex AI ADC runtime execution (`NODE_ENV=production` with IAM service account `roles/aiplatform.user`) has not yet been deployed or executed against GCP.
- Multi-instance distributed persistence still requires migrating local JSON files to Firestore or Cloud SQL before scaling horizontally.


## Production Cloud Run verification — 26 December 2026 (PKT)

This section supersedes the earlier note that production had not been deployed or tested.

Live URL: https://nureviq-growth-agent-664222941126.asia-south1.run.app

| Production smoke test | Observed result |
| --- | --- |
| Cloud Run console | Healthy, serving traffic, asia-south1 |
| Provider | Vertex AI (ADC), gemini-3.5-flash-lite, Configured |
| Sales diagnosis | Existing successful live result observed: 2 tool calls, 4,415 ms, 21.26% weekend revenue decline |
| Dynamic replan | PASS: PKR 40,000, salon cap 15%, all three merchant checks passed; projected revenue PKR 153,194; projected margin 25.1% |
| Infeasible stress test | PASS: 60% restaurant margin requirement rejected; attainable margin 36.96%; no approval submission control |
| Human approval | PASS: submitted and approved simulated revised campaign wcamp-954587, audit note recorded; approval disabled for violated baseline |

These are observed production browser checks, not a rerun of the original nine automated tests. No real customer messages were sent. Revenue and margin projections are synthetic estimates. Production AI comparison and insufficient-evidence scenarios were not independently rerun during this verification. Cloud Run local JSON state is ephemeral across restarts; durable storage is needed before production scaling.
