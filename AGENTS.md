# AGENTS.md — Neurovic AI Growth Agent

## Engineering Standards

1. **Server-Side AI Only:** Never import `@google/genai` or read `GEMINI_API_KEY` inside `src/`. All model invocations run in `server/aiClient.ts` and `server/agent.ts`.
2. **Deterministic Math:** Financial arithmetic (revenues, discounts, COGS, overhead, margins, ROI, redemptions, and constraint checks) must reside in `server/analytics.ts`, `server/segmentation.ts`, and `server/planner.ts`. Never ask Gemini to perform arithmetic that tools can compute.
3. **Dual-Mode AI Config:**
   - Preview / AI Studio: `GEMINI_API_KEY`
   - Production Cloud Run / Vertex AI: `GOOGLE_GENAI_USE_ENTERPRISE=true`, `GOOGLE_CLOUD_PROJECT`, `GOOGLE_CLOUD_LOCATION` (ADC, no API key required)
4. **Honest Evidence & Uncertainty:** Always distinguish historical facts from projected estimates. Always report missing data limitations (competitor pricing, foot traffic, paid social reach, churn exit surveys). Never fabricate AI outputs when API calls fail.
5. **Human Governance:** No campaign can bypass `Awaiting Approval` to `Approved`, and infeasible campaigns cannot be approved. No real customer messages are ever dispatched.
6. **Documentation Sync:** Keep `docs/PROGRESS.md` and `docs/TEST_RESULTS.md` updated whenever code or tests change.
