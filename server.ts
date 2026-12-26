import "dotenv/config";
import express from "express";
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import {
  computeDashboardOverview,
  computeMerchantPerformance,
  computeWeekendDiagnosis,
} from "./server/analytics.ts";
import { getAiRuntimeConfig } from "./server/aiClient.ts";
import { AgentExecutionError, runGrowthAgent } from "./server/agent.ts";
import {
  createWorkflowCampaign,
  getAgentRuns,
  getDataset,
  getWorkflowCampaigns,
  transitionWorkflowCampaign,
} from "./server/dataStore.ts";
import {
  buildBaselineCompetitionPlan,
  compareReplan,
  generateCampaignOptions,
} from "./server/planner.ts";
import { segmentCustomers } from "./server/segmentation.ts";
import type { CampaignStatus, CustomerSegmentName } from "./shared/types.ts";

const app = express();
const PORT = Number(process.env.PORT || 3000);

app.disable("x-powered-by");
app.use((_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  next();
});

app.use(express.json({ limit: "1mb" }));

// Safe runtime metadata (never returns API keys or secrets)
app.get("/api/health", (_req, res) => {
  const aiConfig = getAiRuntimeConfig();
  res.json({
    status: "ok",
    aiProvider: aiConfig.provider,
    aiConfigured: aiConfig.configured,
    model: aiConfig.model,
    vertexLocation: aiConfig.location,
    vertexEnvPresent: aiConfig.vertexEnvPresent,
    previewModeNotice: aiConfig.previewModeNotice,
  });
});

app.get("/api/overview", (_req, res) => {
  const data = getDataset();
  res.json(computeDashboardOverview(data));
});

app.get("/api/merchants", (_req, res) => {
  const data = getDataset();
  res.json({
    merchants: data.merchants,
    performance: computeMerchantPerformance(data),
    offers: data.offers,
  });
});

app.get("/api/segments", (req, res) => {
  const data = getDataset();
  const segmented = segmentCustomers(data.customers, data.transactions, data.merchants);
  const filter = typeof req.query.segment === "string" ? req.query.segment : "";
  const customers =
    filter && filter !== "All"
      ? segmented.customers.filter((c) => c.segment === filter)
      : segmented.customers;
  res.json({
    referenceDate: segmented.referenceDate,
    summaries: segmented.summaries,
    customers,
  });
});

app.get("/api/sales-analytics", (_req, res) => {
  const data = getDataset();
  const overview = computeDashboardOverview(data);
  const diagnosis = computeWeekendDiagnosis(data);

  // Weather bucket breakdown across Oct & Nov weekends for transparent visual proof
  const weatherStats = ["Clear", "Cool", "Light Rain", "Haze"].map((condition) => {
    const octDates = data.dailyContext.filter(
      (d) => d.monthKey === "2026-10" && d.isWeekend && d.weatherCondition === condition
    );
    const novDates = data.dailyContext.filter(
      (d) => d.monthKey === "2026-11" && d.isWeekend && d.weatherCondition === condition
    );
    const avg = (dates: typeof octDates) => {
      if (dates.length === 0) return 0;
      const set = new Set(dates.map((d) => d.date));
      const total = data.transactions
        .filter((t) => set.has(t.date))
        .reduce((s, t) => s + t.netAmountPkr, 0);
      return Math.round(total / dates.length);
    };
    return {
      condition,
      octWeekendDays: octDates.length,
      octAvgDailyRevPkr: avg(octDates),
      novWeekendDays: novDates.length,
      novAvgDailyRevPkr: avg(novDates),
    };
  });

  res.json({
    monthlyTrends: overview.monthlyTrends,
    weeklyTrends: overview.weeklyTrends,
    customerGrowth: overview.customerGrowth,
    merchantPerformance: overview.merchantPerformance,
    diagnosis,
    weatherStats,
    recentTransactions: data.transactions.slice(-30).reverse(),
  });
});

const PlanSchema = z.object({
  totalBudgetPkr: z.number().finite().min(0).max(10000000),
  targetSegments: z
    .array(z.enum(["Loyal", "High-Value", "At-Risk", "Price-Sensitive", "Developing"]))
    .optional(),
  merchantOverrides: z
    .record(
      z.string(),
      z.object({
        maxAllowedDiscountPercent: z.number().finite().min(0).max(90).optional(),
        minProfitMarginPercent: z.number().finite().min(0).max(95).optional(),
        excluded: z.boolean().optional(),
      })
    )
    .optional(),
  scenarioName: z.string().max(120).optional(),
});

app.post("/api/campaigns/plan", (req, res) => {
  const parsed = PlanSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid planning parameters", details: parsed.error.flatten() });
    return;
  }
  const data = getDataset();
  const seg = segmentCustomers(data.customers, data.transactions, data.merchants);
  const options = generateCampaignOptions({
    merchants: data.merchants,
    transactions: data.transactions,
    segmentSummaries: seg.summaries,
    constraints: parsed.data,
  });
  res.json({ options, segmentSummaries: seg.summaries });
});

app.post("/api/scenarios/replan", (req, res) => {
  const parsed = PlanSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid replan constraints", details: parsed.error.flatten() });
    return;
  }
  const data = getDataset();
  const seg = segmentCustomers(data.customers, data.transactions, data.merchants);
  const baseline = buildBaselineCompetitionPlan(
    data.merchants,
    data.transactions,
    seg.summaries,
    50000
  );
  const comparison = compareReplan({
    merchants: data.merchants,
    transactions: data.transactions,
    segmentSummaries: seg.summaries,
    baseline,
    constraints: parsed.data,
  });
  res.json(comparison);
});

app.get("/api/campaigns/workflow", (_req, res) => {
  res.json({ campaigns: getWorkflowCampaigns() });
});

const CreateWorkflowSchema = z.object({
  name: z.string().trim().min(3).max(160),
  scenarioLabel: z.string().trim().min(2).max(160),
  submitForApproval: z.boolean().optional(),
  totalBudgetPkr: z.number().finite().positive().max(10000000),
  optionId: z.string().optional(),
  targetSegments: z
    .array(z.enum(["Loyal", "High-Value", "At-Risk", "Price-Sensitive", "Developing"]))
    .optional(),
  merchantOverrides: PlanSchema.shape.merchantOverrides,
  strategyIndex: z.number().int().min(0).max(1).optional(),
});

app.post("/api/campaigns/workflow", (req, res) => {
  const parsed = CreateWorkflowSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid campaign payload", details: parsed.error.flatten() });
    return;
  }
  // Recompute option deterministically server-side so client cannot forge financial numbers
  const data = getDataset();
  const seg = segmentCustomers(data.customers, data.transactions, data.merchants);
  const options = generateCampaignOptions({
    merchants: data.merchants,
    transactions: data.transactions,
    segmentSummaries: seg.summaries,
    constraints: {
      totalBudgetPkr: parsed.data.totalBudgetPkr,
      targetSegments: parsed.data.targetSegments as CustomerSegmentName[] | undefined,
      merchantOverrides: parsed.data.merchantOverrides,
      scenarioName: parsed.data.scenarioLabel,
    },
  });
  const selected = options[parsed.data.strategyIndex ?? 0];
  const created = createWorkflowCampaign({
    name: parsed.data.name,
    scenarioLabel: parsed.data.scenarioLabel,
    option: selected,
    submitForApproval: parsed.data.submitForApproval ?? true,
  });
  res.status(201).json({ campaign: created });
});

const TransitionSchema = z.object({
  targetStatus: z.enum([
    "Draft",
    "Awaiting Approval",
    "Approved",
    "Rejected",
    "Revision Required",
  ]),
  actor: z.string().trim().min(1).max(80).default("Merchant Reviewer"),
  note: z.string().trim().max(400).default(""),
});

app.post("/api/campaigns/workflow/:id/transition", (req, res) => {
  const parsed = TransitionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid transition payload", details: parsed.error.flatten() });
    return;
  }
  try {
    const updated = transitionWorkflowCampaign({
      id: req.params.id,
      targetStatus: parsed.data.targetStatus as CampaignStatus,
      actor: parsed.data.actor,
      note: parsed.data.note,
    });
    res.json({ campaign: updated });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to update campaign status.";
    res.status(400).json({ error: message });
  }
});

app.get("/api/agent/runs", (_req, res) => {
  res.json({ runs: getAgentRuns() });
});

const AgentQuerySchema = z.object({
  prompt: z.string().trim().min(3).max(2000),
  mode: z.enum(["diagnosis", "planning", "replanning", "general"]).optional(),
});

app.post("/api/agent/run", async (req, res) => {
  const parsed = AgentQuerySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Please enter a valid question (3–2000 characters)." });
    return;
  }
  const reqStart = Date.now();
  try {
    const result = await runGrowthAgent({
      prompt: parsed.data.prompt,
      mode: parsed.data.mode,
    });
    res.json(result);
  } catch (err) {
    if (err instanceof AgentExecutionError) {
      console.error("[api/agent/run] handled error", {
        status: err.status,
        code: err.code,
        retryable: err.retryable,
        elapsedMs: Date.now() - reqStart,
        message: err.message,
      });
      res.status(err.status).json({
        error: err.message,
        code: err.code,
        retryable: err.retryable,
      });
      return;
    }
    const message =
      err instanceof Error ? err.message : "Agent execution failed unexpectedly.";
    console.error("[api/agent/run] unhandled error", {
      elapsedMs: Date.now() - reqStart,
      message,
    });
    res.status(500).json({ error: message, code: "INTERNAL_ERROR", retryable: false });
  }
});

// Return JSON 404 for unknown API paths instead of falling through to SPA HTML
app.use("/api", (_req, res) => {
  res.status(404).json({ error: "API route not found." });
});

// Global Express error handler so malformed JSON or sync errors never crash the worker
app.use(
  (
    err: Error & { status?: number; type?: string },
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction
  ) => {
    if (err.type === "entity.parse.failed") {
      res.status(400).json({ error: "Invalid JSON request body." });
      return;
    }
    console.error("[express] unhandled middleware error:", err.message);
    res.status(err.status ?? 500).json({ error: "Internal server error." });
  }
);

process.on("unhandledRejection", (reason) => {
  console.error("[process] unhandledRejection:", reason instanceof Error ? reason.message : String(reason));
});

process.on("uncaughtException", (err) => {
  console.error("[process] uncaughtException:", err.message);
});

// Mount Vite middleware in dev, or serve static dist/ in production (Cloud Run compatible)
async function start() {
  const distDir = path.resolve(process.cwd(), "dist");
  const isProd = process.env.NODE_ENV === "production" || (fs.existsSync(distDir) && process.argv.includes("--prod"));

  if (isProd && fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  } else {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  }

  const server = app.listen(PORT, "0.0.0.0", () => {
    console.log(
      `Neurovic AI Growth Agent server listening on http://0.0.0.0:${PORT} (mode=${isProd ? "production" : "development"})`
    );
  });

  const shutdown = (signal: string) => {
    console.info(`[process] ${signal} received; closing HTTP server gracefully`);
    server.close(() => {
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10000).unref();
  };
  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
}

start().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
