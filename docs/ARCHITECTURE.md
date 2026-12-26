# System Architecture

## High-Level Flow

```
React + TypeScript SPA (src/)
   │  REST JSON API (/api/*)
   ▼
Express Server (server.ts) — Zod request validation, Vite dev / static dist prod
   ├── server/dataStore.ts      → Loads data/*.json, atomic writes for workflow & audit logs
   ├── server/analytics.ts      → KPIs, trends, merchant comparisons, weekend diagnosis
   ├── server/segmentation.ts   → Deterministic RFM + discount sensitivity cohorting
   ├── server/planner.ts        → Campaign options, margin floor & discount cap enforcement, replanning
   ├── server/aiClient.ts       → Dual-mode GoogleGenAI (Gemini API key or Vertex AI ADC)
   └── server/agent.ts          → Multi-step function-calling loop (ai.interactions.create, store: false)
```

## Agent Tool Registry

| Tool | Purpose | Backing Module |
| --- | --- | --- |
| `query_merchant_data` | Merchant profiles, cost ratios, caps, historical revenue | `analytics.ts` |
| `analyze_transactions` | Monthly/overall sales, weekend vs weekday split, margins | `analytics.ts` |
| `diagnose_weekend_sales` | Offer expiry causal test, weather confounder check, data gaps | `analytics.ts` |
| `segment_customers` | Customer segment summaries + measurable sample evidence | `segmentation.ts` |
| `get_historical_campaigns` | Completed campaign outcomes (spend, redemptions, margin) | `dataStore.ts` |
| `compare_campaign_options` | Generates and validates Balanced vs Margin Protection plans | `planner.ts` |
| `validate_campaign_allocation` | Checks custom allocations against budget, caps, and margins | `planner.ts` |
| `replan_for_constraints` | Computes before-and-after deltas from PKR 50,000 baseline | `planner.ts` |

## Data Model (Relational JSON)

- `merchants.json` (`id`: `m-rest`, `m-salon`, `m-cloth`)
- `customers.json` (`id`: `c-001`..`c-120`, FK `preferredMerchantId`)
- `offers.json` (`id`: `off-*`, FK `merchantId`)
- `transactions.json` (`id`: `tx-0001`..`tx-0668`, FK `customerId`, `merchantId`, `offerId`, `campaignId`)
- `campaigns.json` (historical completed campaigns, FK `merchantIds`, `offerId`)
- `daily_context.json` (weather log linked by `date`)
- `workflow_campaigns.json` (persisted approval state machine + audit history)
- `agent_runs.json` (persisted Gemini agent tool traces, max 40 latest runs)

## Security Boundaries

- All LLM credentials remain exclusively server-side (`process.env`).
- `/api/health` exposes only boolean configuration flags and provider name — never key values.
- All mutation endpoints validate request bodies via Zod and recompute financial totals server-side so clients cannot tamper with campaign projections or bypass margin checks.
- React binds text declaratively (no raw HTML injection).
