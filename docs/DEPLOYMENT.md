# Deployment Guide (AI Studio Preview & Google Cloud Run)

## Architecture Summary

| Environment | AI Provider | Auth Mechanism | Default Model | API Key Required? |
| --- | --- | --- | --- | --- |
| AI Studio Preview / Local Dev (`NODE_ENV !== "production"`) | Gemini API | `GEMINI_API_KEY` (server-side) | `gemini-3.5-flash-lite` | Yes (via Secrets) |
| Google Cloud Run Production (`NODE_ENV=production`) | Vertex AI (Google Cloud Agent Platform) | Application Default Credentials (ADC) | `gemini-3.5-flash-lite` | **No** |

> `gemini-3.5-flash-lite` is verified supported on Vertex AI with `location="global"` and multi-step function calling via `@google/genai`. Override anytime via server-side `GEMINI_MODEL`.

---

## Mode 1: AI Studio Preview / Local Development

```env
GEMINI_API_KEY=<set via Settings > Secrets>
PORT=3000
NODE_ENV=development
```

Even if Cloud Run Vertex AI variables (`GOOGLE_GENAI_USE_ENTERPRISE=1`, `GOOGLE_CLOUD_PROJECT=neurovic-ai-growth-agent`, `GOOGLE_CLOUD_LOCATION=global`) are pre-staged in AI Studio Secrets, preview (`NODE_ENV !== "production"`) stays on `GEMINI_API_KEY` automatically so preview remains operational when ADC is not attached.

To explicitly test Vertex AI locally when you have `gcloud auth application-default login` configured, set `GOOGLE_GENAI_ALLOW_VERTEX_IN_DEV=true`.

```bash
npm run dev
```

---

## Mode 2: Google Cloud Run Production (Vertex AI + ADC)

Production uses the included multi-stage non-root **`Dockerfile`** (`node:22-slim`, binding `0.0.0.0:${PORT}`, defaulting to `PORT=8080`, running `node server.ts` natively with no `devDependencies`).

### Production Environment Variables (see `.env.production.example`)

```env
NODE_ENV=production
PORT=8080
GOOGLE_GENAI_USE_ENTERPRISE=1
GOOGLE_CLOUD_PROJECT=neurovic-ai-growth-agent
GOOGLE_CLOUD_LOCATION=global
GEMINI_MODEL=gemini-3.5-flash-lite
```

Do **not** set `GEMINI_API_KEY` in Cloud Run.

### Manual Prerequisite Checklist (Run Yourself — Nothing Is Deployed Automatically)

1. Confirm billing and required APIs are enabled on `neurovic-ai-growth-agent`:
   ```bash
   gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com aiplatform.googleapis.com --project=neurovic-ai-growth-agent
   ```
2. Grant the Cloud Run runtime service account Vertex AI access (`roles/aiplatform.user`):
   ```bash
   PROJECT_NUMBER=$(gcloud projects describe neurovic-ai-growth-agent --format="value(projectNumber)")
   gcloud projects add-iam-policy-binding neurovic-ai-growth-agent \
     --member="serviceAccount:${PROJECT_NUMBER}-compute@developer.gserviceaccount.com" \
     --role="roles/aiplatform.user"
   ```
   *(For stricter least privilege, create a dedicated service account with only `roles/aiplatform.user` and pass `--service-account` to `gcloud run deploy`.)*
3. Deploy manually from the exported repository root:
   ```bash
   gcloud run deploy nureviq-growth-agent \
     --source . \
     --project neurovic-ai-growth-agent \
     --region asia-south1 \
     --allow-unauthenticated \
     --set-env-vars "NODE_ENV=production,GOOGLE_GENAI_USE_ENTERPRISE=1,GOOGLE_CLOUD_PROJECT=neurovic-ai-growth-agent,GOOGLE_CLOUD_LOCATION=global,GEMINI_MODEL=gemini-3.5-flash-lite"
   ```
   *(Note: Cloud Run injects `PORT=8080` automatically; do not pass `PORT` manually.)*
4. Verify deployment health (confirm `aiProvider: "vertex-ai"`, `configured: true`, `location: "global"` — no key exposed):
   ```bash
   curl https://<CLOUD_RUN_URL>/api/health
   ```

### Pre-Export Security Verification

- `.gitignore` and `.dockerignore` exclude `.env`, `.env.*` (except `.env.example` and `.env.production.example`), `*.pem`, `*.key`, `service-account*.json`, `credentials*.json`, `*adc*.json`, `*.tmp`, and runtime JSON state files (`data/agent_runs.json`, `data/workflow_campaigns.json`).
- Synthetic fixture JSON files (`merchants.json`, `customers.json`, `offers.json`, `transactions.json`, `campaigns.json`, `daily_context.json`) remain tracked so the container starts cleanly with realistic synthetic data.
- Security headers (`X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`), `x-powered-by` disabled, and graceful `SIGTERM`/`SIGINT` draining are configured in `server.ts`.

### Production Scaling Note

Local JSON persistence (`data/workflow_campaigns.json`, `data/agent_runs.json`) works reliably on a single Cloud Run instance (`--max-instances=1`). Before scaling horizontally across multiple stateless containers, migrate runtime persistence to Firestore or Cloud SQL.
