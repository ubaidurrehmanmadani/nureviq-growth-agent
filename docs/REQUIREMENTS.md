# Functional & Non-Functional Requirements

| # | Requirement | Implementation | Status |
| --- | --- | --- | --- |
| 1 | Business Intelligence Dashboard with calculated KPIs | `server/analytics.ts`, `OverviewView.tsx`, `SalesAnalyticsView.tsx` | Complete |
| 2 | Linked synthetic datasets (3+ merchants, 100+ customers, 500+ tx) | `scripts/generateData.ts` → `data/*.json` (3 / 120 / 668) | Complete |
| 3 | Customer segmentation (≥ 3 segments with measurable rules) | `server/segmentation.ts` (Loyal, High-Value, At-Risk, Price-Sensitive, Developing) | Complete |
| 4 | Multi-step Gemini AI Growth Agent with backend tools & timeline | `server/agent.ts`, `AgentView.tsx`, `AgentActivityView.tsx` | Complete |
| 5 | Sales diagnosis with true cause, misleading correlation, missing data | Oct 31 bundle expiry vs weather confounder + explicit limitations | Complete |
| 6 | Campaign planner comparing ≥ 2 options with deterministic math | `server/planner.ts`, `CampaignPlannerView.tsx` | Complete |
| 7 | Human approval workflow (5 states, no real messaging) | `server/dataStore.ts`, `ApprovalCenterView.tsx` | Complete |
| 8 | Dynamic replanning demo (PKR 50k → 40k, Salon ≤ 15%, infeasible case) | `server/planner.ts`, `TestScenariosView.tsx` | Complete |
| 9 | Enterprise white & navy SaaS dashboard with all 9 views | `src/App.tsx` + 9 modular view components | Complete |
| 10 | Dual-mode security (AI Studio key + Vertex AI Cloud Run ADC) | `server/aiClient.ts`, `.env.example`, `docs/DEPLOYMENT.md` | Complete |
| 11 | Executed automated test suite | `tests/neurovic.test.ts` (`npm test`) | Complete (9/9 passing) |
| 12 | Full project documentation | `README.md`, `AGENTS.md`, `docs/*.md` | Complete |
