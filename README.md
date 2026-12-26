# NUREVIQ AI Growth Agent

**Challenge Category:** GDG Peshawar BuildSprint 2026 — Category 2: AI Agents for Merchant Growth  
**Developer:** Ubaid Ur Rehman · NUREVIQ

## Overview

NUREVIQ AI Growth Agent is a full-stack agentic merchant growth platform built with React, TypeScript, Node.js/Express, Recharts, and `@google/genai` server-side function calling. All financial metrics, customer segments, causal diagnosis checks, and campaign constraints are calculated deterministically on the backend from linked synthetic JSON datasets.

## Synthetic Dataset Summary

Generated deterministically via `npm run generate:data` (`scripts/generateData.ts`, seed `20261226`):
- **3 merchants:** Khyber Hearth Restaurant (`m-rest`), Zara Studio Salon (`m-salon`), Frontier Threads Apparel (`m-cloth`)
- **120 synthetic customers:** `c-001` through `c-120` across Peshawar neighborhoods
- **9 linked offers:** including expired October weekend bundles (`HEARTHWKND20`, `GLOWWKND18`)
- **668 linked transactions:** Oct 1 – Dec 25, 2026
- **3 completed historical campaigns** + persisted workflow campaigns for human approval
- **Daily weather context:** engineered to test confounding correlation vs true root cause

> Zero real customer data or Bogo Liv data is used. No messages are ever sent to real customers.

## Key Capabilities

1. **Executive Overview & Sales Analytics:** Real-time computed KPIs, weekly weekend vs weekday revenue trends, merchant margins, customer growth, and weather confounder proof.
2. **Customer Segmentation:** Measurable RFM + discount sensitivity classification (`Loyal`, `High-Value`, `At-Risk`, `Price-Sensitive`, `Developing`) with per-customer selection evidence.
3. **Multi-Step Gemini AI Growth Agent:** Server-side `ai.interactions.create` tool loop calling 8 deterministic backend tools with auditable execution traces (`gemini-3.5-flash-lite` default for low-latency tool execution, overridable via `GEMINI_MODEL`).
4. **Campaign Planner:** Compares two alternatives (`Balanced Weekend Recovery` vs `Margin Protection`) with explicit assumptions, risks, justifications, historical basis, and deterministic projections.
5. **Human Approval Workflow:** Manages `Draft`, `Awaiting Approval`, `Approved`, `Rejected`, and `Revision Required` transitions with full audit history.
6. **Dynamic Replanning Scenarios:** Interactive competition demo showing initial `PKR 50,000` plan vs `PKR 40,000` + Salon `≤ 15%` cap, plus an infeasible margin stress test.

## Running Locally (AI Studio Preview / Dev)

```bash
npm install
npm run generate:data   # Optional: regenerate deterministic synthetic JSON datasets
npm test                # Execute deterministic unit & integration test suite
npm run lint            # TypeScript check
npm run dev             # Start Express + Vite dev server on http://0.0.0.0:3000
```

## Production Build & Google Cloud Run (Vertex AI ADC)

Production runs strictly through **Google Cloud Vertex AI** using **Application Default Credentials** — no `GEMINI_API_KEY` is required.

```bash
npm run build
NODE_ENV=production \
GOOGLE_GENAI_USE_ENTERPRISE=1 \
GOOGLE_CLOUD_PROJECT=neurovic-ai-growth-agent \
GOOGLE_CLOUD_LOCATION=global \
PORT=8080 \
npm start
```

See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) and `.env.production.example` for the complete Cloud Run Dockerfile, IAM requirements (`roles/aiplatform.user`), and manual deployment commands.

## Security & Source Control Hygiene

- Local `.env*` files, private keys (`*.pem`, `*.key`), service account JSON credentials, and runtime audit/workflow state files are excluded via `.gitignore` and `.dockerignore`.
- All AI calls run exclusively on the server (`server/aiClient.ts`, `server/agent.ts`).
- Preview (`NODE_ENV !== "production"`) remains operational on `GEMINI_API_KEY` even if Vertex AI environment variables are pre-staged in AI Studio Secrets.
- No paid Google Cloud services are enabled or deployed automatically.
