import crypto from "node:crypto";
import type {
  AgentRunRecord,
  AgentToolTrace,
  CustomerSegmentName,
  ReplanConstraints,
} from "../shared/types.ts";
import {
  computeDashboardOverview,
  computeMerchantPerformance,
  computeMonthlyTrends,
  computeWeekendDiagnosis,
} from "./analytics.ts";
import { getGenAiClient } from "./aiClient.ts";
import { getDataset, saveAgentRun } from "./dataStore.ts";
import {
  buildBaselineCompetitionPlan,
  compareReplan,
  evaluateCampaignOption,
  generateCampaignOptions,
} from "./planner.ts";
import { segmentCustomers } from "./segmentation.ts";

const AGENT_TOOLS = [
  {
    type: "function" as const,
    name: "query_merchant_data",
    description:
      "Retrieve merchant profiles, cost structures (COGS/overhead), minimum profit margins, discount caps, and historical sales performance.",
    parameters: {
      type: "object",
      properties: {
        merchantId: {
          type: "string",
          description: "Optional merchant ID filter (m-rest, m-salon, m-cloth).",
        },
      },
    },
  },
  {
    type: "function" as const,
    name: "analyze_transactions",
    description:
      "Analyze synthetic transaction history for monthly trends, weekend vs weekday sales, AOV, discounts, and profit margins.",
    parameters: {
      type: "object",
      properties: {
        monthKey: {
          type: "string",
          description: "Optional month filter (2026-10, 2026-11, or 2026-12).",
        },
      },
    },
  },
  {
    type: "function" as const,
    name: "diagnose_weekend_sales",
    description:
      "Run the controlled causal diagnosis comparing October 2026 vs November 2026 weekends, including offer expiry evidence, weather confounder check, and explicit data limitations.",
    parameters: {
      type: "object",
      properties: {
        includeWeatherCheck: {
          type: "boolean",
          description: "Whether to include weather confounder verification (default true).",
        },
      },
    },
  },
  {
    type: "function" as const,
    name: "segment_customers",
    description:
      "Run deterministic behavioral customer segmentation (Loyal, High-Value, At-Risk, Price-Sensitive, Developing) with measurable rules and sample customer IDs.",
    parameters: {
      type: "object",
      properties: {
        segmentFilter: {
          type: "string",
          description: "Optional segment name to inspect sample customers from.",
        },
      },
    },
  },
  {
    type: "function" as const,
    name: "get_historical_campaigns",
    description:
      "Fetch completed historical campaign facts including spend, redemptions, incremental revenue, and actual profit margin.",
    parameters: {
      type: "object",
      properties: {},
    },
  },
  {
    type: "function" as const,
    name: "compare_campaign_options",
    description:
      "Generate and deterministically compare two campaign alternatives (Balanced Recovery vs Margin Protection) under specified budget and merchant constraint overrides.",
    parameters: {
      type: "object",
      properties: {
        totalBudgetPkr: {
          type: "number",
          description: "Total campaign budget in PKR.",
        },
        salonMaxDiscountPercent: {
          type: "number",
          description: "Optional override cap for Salon max discount percentage.",
        },
        restaurantMaxDiscountPercent: {
          type: "number",
          description: "Optional override cap for Restaurant max discount percentage.",
        },
        clothingMaxDiscountPercent: {
          type: "number",
          description: "Optional override cap for Clothing Store max discount percentage.",
        },
        targetSegments: {
          type: "array",
          items: { type: "string" },
          description: "Target segments (Loyal, High-Value, At-Risk, Price-Sensitive).",
        },
      },
      required: ["totalBudgetPkr"],
    },
  },
  {
    type: "function" as const,
    name: "validate_campaign_allocation",
    description:
      "Deterministically validate a custom allocation of budget and discount % per merchant against total budget, discount caps, and minimum profit margin floors.",
    parameters: {
      type: "object",
      properties: {
        totalBudgetPkr: {
          type: "number",
          description: "Total budget constraint in PKR.",
        },
        allocations: {
          type: "array",
          description: "Merchant allocations to validate.",
          items: {
            type: "object",
            properties: {
              merchantId: { type: "string" },
              budgetPkr: { type: "number" },
              discountPercent: { type: "number" },
            },
            required: ["merchantId", "budgetPkr", "discountPercent"],
          },
        },
      },
      required: ["totalBudgetPkr", "allocations"],
    },
  },
  {
    type: "function" as const,
    name: "replan_for_constraints",
    description:
      "Replan from the initial PKR 50,000 three-merchant campaign to a new constrained scenario (e.g., PKR 40,000 and Salon max discount 15%) and return exact before-and-after deltas.",
    parameters: {
      type: "object",
      properties: {
        newBudgetPkr: {
          type: "number",
          description: "Revised total budget in PKR.",
        },
        salonMaxDiscountPercent: {
          type: "number",
          description: "Optional Salon max discount cap percentage.",
        },
        restaurantMaxDiscountPercent: {
          type: "number",
          description: "Optional Restaurant max discount cap percentage.",
        },
        clothingMaxDiscountPercent: {
          type: "number",
          description: "Optional Clothing max discount cap percentage.",
        },
      },
      required: ["newBudgetPkr"],
    },
  },
];

const SYSTEM_INSTRUCTION = `You are the Neurovic AI Growth Agent for a multi-merchant growth platform (Khyber Hearth Restaurant, Zara Studio Salon, and Frontier Threads Apparel in Peshawar).

CRITICAL RULES:
1. Always call backend tools to retrieve facts, diagnose patterns, segment customers, and compute campaign financials. Never invent numbers or do financial arithmetic in your head—report exact figures returned by the tools.
2. Clearly distinguish HISTORICAL FACTS (from synthetic Oct–Dec 2026 transactions/campaigns) from PROJECTIONS (campaign estimates).
3. When diagnosing the November weekend sales drop, always check the weather confounder using diagnose_weekend_sales. Explicitly reject weather as a misleading correlation and explain the measurable root cause (October 31 weekend bundle offer expiry at Restaurant & Salon).
4. Explicitly state insufficient data whenever a hypothesis involves data not present in the dataset (competitor pricing, foot-traffic counters, paid social ad reach/impressions, customer exit surveys).
5. Always enforce every merchant's discount cap and minimum profit margin. If a scenario is infeasible, state exactly which constraint fails and why.
6. Campaigns require human approval before simulated activation—never claim messages were sent to real customers.
7. Respond with clear, executive-grade prose organized into concise headings: Findings, Evidence & Rejected Patterns, Data Limitations (if relevant), and Recommended Action.`;

function executeTool(
  name: string,
  args: Record<string, unknown>
): { output: unknown; trace: Omit<AgentToolTrace, "id" | "timestamp" | "durationMs"> } {
  const data = getDataset();

  if (name === "query_merchant_data") {
    const perf = computeMerchantPerformance(data);
    const merchantId = typeof args.merchantId === "string" ? args.merchantId : undefined;
    const filtered = merchantId ? perf.filter((m) => m.merchantId === merchantId) : perf;
    return {
      output: filtered,
      trace: {
        toolName: name,
        arguments: args,
        resultSummary: `Loaded performance and constraint rules for ${filtered.length} merchant(s).`,
        keyMetrics: {
          merchants: filtered.length,
          totalNetRevenuePkr: filtered.reduce((s, m) => s + m.netRevenuePkr, 0),
        },
        decisionJustification:
          "Retrieved verified merchant COGS, overhead, minimum profit margin floors, and discount caps before planning.",
      },
    };
  }

  if (name === "analyze_transactions") {
    const monthKey = typeof args.monthKey === "string" ? args.monthKey : undefined;
    const txs = monthKey
      ? data.transactions.filter((t) => t.monthKey === monthKey)
      : data.transactions;
    const overview = computeDashboardOverview(data);
    const monthly = computeMonthlyTrends(txs);
    const netRev = txs.reduce((s, t) => s + t.netAmountPkr, 0);
    const wkndRev = txs.filter((t) => t.isWeekend).reduce((s, t) => s + t.netAmountPkr, 0);
    const profit = txs.reduce((s, t) => s + t.profitPkr, 0);
    return {
      output: {
        filterMonth: monthKey ?? "all (Oct-Dec 2026)",
        transactionCount: txs.length,
        netRevenuePkr: netRev,
        weekendRevenuePkr: wkndRev,
        weekdayRevenuePkr: netRev - wkndRev,
        profitPkr: profit,
        marginPercent: netRev > 0 ? Math.round((profit / netRev) * 10000) / 100 : 0,
        monthlyTrends: monthly,
        referenceDate: overview.referenceDate,
      },
      trace: {
        toolName: name,
        arguments: args,
        resultSummary: `Analyzed ${txs.length} transaction records totaling PKR ${netRev.toLocaleString()}.`,
        keyMetrics: {
          transactions: txs.length,
          netRevenuePkr: netRev,
          weekendRevenuePkr: wkndRev,
        },
        decisionJustification:
          "Aggregated deterministic revenue, weekend/weekday split, and profit margin directly from relational transaction rows.",
      },
    };
  }

  if (name === "diagnose_weekend_sales") {
    const report = computeWeekendDiagnosis(data);
    return {
      output: report,
      trace: {
        toolName: name,
        arguments: args,
        resultSummary: `Weekend revenue changed ${report.weekendRevenueChangePercent}% Oct→Nov; clear-weather weekends dropped ${report.weatherConfounderCheck.clearWeatherDropPercent}%.`,
        keyMetrics: {
          weekendChangePct: report.weekendRevenueChangePercent,
          clearWeekendDropPct: report.weatherConfounderCheck.clearWeatherDropPercent,
          octOfferRedemptions: report.offerExpiryEvidence.octWeekendDiscountedOrders,
          novOfferRedemptions: report.offerExpiryEvidence.novWeekendDiscountedOrders,
        },
        decisionJustification:
          "Tested offer expiry hypothesis against weather confounding hypothesis to avoid blaming a misleading correlation.",
      },
    };
  }

  if (name === "segment_customers") {
    const seg = segmentCustomers(data.customers, data.transactions, data.merchants);
    const filter = typeof args.segmentFilter === "string" ? args.segmentFilter : undefined;
    const sample = filter
      ? seg.customers
          .filter((c) => c.segment.toLowerCase() === filter.toLowerCase())
          .slice(0, 8)
      : seg.customers.slice(0, 6);
    return {
      output: {
        referenceDate: seg.referenceDate,
        totalCustomers: seg.customers.length,
        summaries: seg.summaries,
        sampleCustomers: sample.map((c) => ({
          id: c.customerId,
          name: c.name,
          segment: c.segment,
          orders: c.totalOrders,
          spendPkr: c.totalSpendPkr,
          recencyDays: c.recencyDays,
          discountRate: c.discountRate,
          reason: c.selectionReason,
        })),
      },
      trace: {
        toolName: name,
        arguments: args,
        resultSummary: `Segmented ${seg.customers.length} customers into measurable behavioral cohorts.`,
        keyMetrics: {
          totalCustomers: seg.customers.length,
          atRiskCount: seg.summaries.find((s) => s.segment === "At-Risk")?.customerCount ?? 0,
          loyalCount: seg.summaries.find((s) => s.segment === "Loyal")?.customerCount ?? 0,
        },
        decisionJustification:
          "Identified measurable target cohorts (recency, frequency, spend, discount sensitivity) prior to campaign targeting.",
      },
    };
  }

  if (name === "get_historical_campaigns") {
    return {
      output: data.historicalCampaigns,
      trace: {
        toolName: name,
        arguments: args,
        resultSummary: `Loaded ${data.historicalCampaigns.length} historical completed campaigns for factual benchmarking.`,
        keyMetrics: {
          campaigns: data.historicalCampaigns.length,
        },
        decisionJustification:
          "Grounded recommendations in historical campaign outcomes rather than unverified assumptions.",
      },
    };
  }

  if (
    name === "compare_campaign_options" ||
    name === "replan_for_constraints"
  ) {
    const budget = Number(
      name === "replan_for_constraints" ? args.newBudgetPkr : args.totalBudgetPkr
    );
    const overrides: ReplanConstraints["merchantOverrides"] = {};
    if (typeof args.salonMaxDiscountPercent === "number") {
      overrides["m-salon"] = { maxAllowedDiscountPercent: args.salonMaxDiscountPercent };
    }
    if (typeof args.restaurantMaxDiscountPercent === "number") {
      overrides["m-rest"] = { maxAllowedDiscountPercent: args.restaurantMaxDiscountPercent };
    }
    if (typeof args.clothingMaxDiscountPercent === "number") {
      overrides["m-cloth"] = { maxAllowedDiscountPercent: args.clothingMaxDiscountPercent };
    }
    const seg = segmentCustomers(data.customers, data.transactions, data.merchants);

    if (name === "replan_for_constraints") {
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
        constraints: { totalBudgetPkr: budget, merchantOverrides: overrides },
      });
      return {
        output: comparison,
        trace: {
          toolName: name,
          arguments: args,
          resultSummary: comparison.feasible
            ? `Replanned PKR 50,000 → PKR ${budget.toLocaleString()}; projected margin ${comparison.revised.projectedProfitMarginPercent}%.`
            : `Replan infeasible: ${comparison.revised.infeasibilityReasons[0] ?? "constraint conflict"}`,
          keyMetrics: {
            budgetAfterPkr: comparison.revised.allocatedBudgetPkr,
            revenueDeltaPkr: comparison.revenueDeltaPkr,
            marginAfterPct: comparison.revised.projectedProfitMarginPercent,
          },
          decisionJustification:
            "Re-optimized allocations deterministically under revised budget and merchant discount caps with strict margin enforcement.",
        },
      };
    }

    const targetSegments = Array.isArray(args.targetSegments)
      ? (args.targetSegments as CustomerSegmentName[])
      : (["Loyal", "At-Risk"] as CustomerSegmentName[]);
    const options = generateCampaignOptions({
      merchants: data.merchants,
      transactions: data.transactions,
      segmentSummaries: seg.summaries,
      constraints: {
        totalBudgetPkr: budget,
        merchantOverrides: overrides,
        targetSegments,
      },
    });
    return {
      output: options,
      trace: {
        toolName: name,
        arguments: args,
        resultSummary: `Generated and validated ${options.length} campaign alternatives under PKR ${budget.toLocaleString()}.`,
        keyMetrics: {
          optionsCount: options.length,
          optionAMarginPct: options[0]?.projectedProfitMarginPercent ?? 0,
          optionBMarginPct: options[1]?.projectedProfitMarginPercent ?? 0,
        },
        decisionJustification:
          "Compared Balanced Recovery vs Margin Protection options using deterministic server-side financial calculations.",
      },
    };
  }

  if (name === "validate_campaign_allocation") {
    const budget = Number(args.totalBudgetPkr ?? 0);
    const allocs = Array.isArray(args.allocations)
      ? (args.allocations as Array<{
          merchantId: string;
          budgetPkr: number;
          discountPercent: number;
        }>)
      : [];
    const seg = segmentCustomers(data.customers, data.transactions, data.merchants);
    const result = evaluateCampaignOption({
      id: "opt-validated",
      label: "Custom Allocation Validation",
      strategyType: "Custom",
      targetAudience: ["Loyal", "At-Risk"],
      segmentSummaries: seg.summaries,
      allocations: allocs,
      merchants: data.merchants,
      transactions: data.transactions,
      validation: { totalBudgetPkr: budget },
      assumptions: ["Validated directly against merchant COGS, overhead, and discount caps."],
      risks: [],
      justification: "Deterministic constraint verification requested by agent.",
      historicalBasisNote: "Historical AOV used for redemption estimate.",
    });
    return {
      output: result,
      trace: {
        toolName: name,
        arguments: args,
        resultSummary: result.feasible
          ? `Validation passed (PKR ${result.allocatedBudgetPkr.toLocaleString()}, ${result.projectedProfitMarginPercent}% margin).`
          : `Validation failed: ${result.infeasibilityReasons.join("; ")}`,
        keyMetrics: {
          feasible: result.feasible ? "Yes" : "No",
          projectedMarginPct: result.projectedProfitMarginPercent,
        },
        decisionJustification:
          "Checked exact budget ceiling, discount caps, and minimum profit margin floors server-side.",
      },
    };
  }

  throw new Error(`Unknown agent tool: ${name}`);
}

function buildEvidenceSummary(traces: AgentToolTrace[]) {
  const historicalFacts: string[] = [];
  const rejectedCorrelations: string[] = [];
  const insufficientDataFlags: string[] = [];
  const projections: string[] = [];

  for (const t of traces) {
    if (t.toolName === "diagnose_weekend_sales") {
      historicalFacts.push(
        `Weekend revenue shifted ${t.keyMetrics.weekendChangePct}% Oct→Nov; weekend offer redemptions fell from ${t.keyMetrics.octOfferRedemptions} to ${t.keyMetrics.novOfferRedemptions}.`
      );
      rejectedCorrelations.push(
        `Weather confounding rejected: Clear-weather November weekends still dropped ${t.keyMetrics.clearWeekendDropPct}% vs clear October weekends.`
      );
      insufficientDataFlags.push(
        "Competitor pricing, foot-traffic counters, paid social ad reach, and churn exit surveys are absent from the dataset."
      );
    } else if (t.toolName === "analyze_transactions") {
      historicalFacts.push(
        `Analyzed ${t.keyMetrics.transactions} historical transactions totaling PKR ${Number(t.keyMetrics.netRevenuePkr).toLocaleString()}.`
      );
    } else if (t.toolName === "segment_customers") {
      historicalFacts.push(
        `Segmented ${t.keyMetrics.totalCustomers} customers (${t.keyMetrics.atRiskCount} At-Risk, ${t.keyMetrics.loyalCount} Loyal).`
      );
    } else if (t.toolName === "compare_campaign_options") {
      projections.push(
        `Projected margins: Option A ${t.keyMetrics.optionAMarginPct}%, Option B ${t.keyMetrics.optionBMarginPct}% (deterministic estimates, not guarantees).`
      );
    } else if (t.toolName === "replan_for_constraints") {
      projections.push(
        `Replanned budget PKR ${Number(t.keyMetrics.budgetAfterPkr).toLocaleString()} with projected revenue delta PKR ${Number(t.keyMetrics.revenueDeltaPkr).toLocaleString()} and ${t.keyMetrics.marginAfterPct}% projected margin.`
      );
    }
  }

  return { historicalFacts, rejectedCorrelations, insufficientDataFlags, projections };
}

export class AgentExecutionError extends Error {
  status: number;
  code: string;
  retryable: boolean;

  constructor(message: string, status = 500, code = "AGENT_ERROR", retryable = false) {
    super(message);
    this.name = "AgentExecutionError";
    this.status = status;
    this.code = code;
    this.retryable = retryable;
  }
}

function parseToolArgs(raw: unknown): Record<string, unknown> {
  if (!raw) return {};
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : {};
    } catch {
      return {};
    }
  }
  if (typeof raw === "object" && !Array.isArray(raw)) {
    return raw as Record<string, unknown>;
  }
  return {};
}

function extractTextFromInteraction(interaction: {
  output_text?: string;
  steps?: Array<Record<string, unknown>>;
}): string {
  if (typeof interaction.output_text === "string" && interaction.output_text.trim()) {
    return interaction.output_text.trim();
  }
  const parts: string[] = [];
  for (const step of interaction.steps ?? []) {
    if (step.type === "model_output" && Array.isArray(step.content)) {
      for (const block of step.content as Array<Record<string, unknown>>) {
        if (block.type === "text" && typeof block.text === "string" && block.text.trim()) {
          parts.push(block.text.trim());
        }
      }
    }
  }
  return parts.join("\n\n").trim();
}

function isTransientUpstreamError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const e = err as { status?: number; code?: string; message?: string };
  if (e.status && [429, 500, 502, 503, 504].includes(e.status)) return true;
  const msg = (e.message ?? "").toLowerCase();
  return (
    msg.includes("timeout") ||
    msg.includes("timed out") ||
    msg.includes("econnreset") ||
    msg.includes("fetch failed") ||
    msg.includes("socket hang up") ||
    msg.includes("temporarily unavailable") ||
    msg.includes("overloaded")
  );
}

function classifyUpstreamError(err: unknown): AgentExecutionError {
  if (err instanceof AgentExecutionError) return err;
  const e = (err ?? {}) as { status?: number; message?: string };
  const msg = e.message || String(err);
  const lower = msg.toLowerCase();

  if (lower.includes("not configured")) {
    return new AgentExecutionError(msg, 503, "AI_NOT_CONFIGURED", false);
  }
  if (e.status === 401 || e.status === 403 || lower.includes("permission_denied")) {
    return new AgentExecutionError(
      "Upstream AI authentication/permission error. Verify server GEMINI_API_KEY (or Vertex AI service account permissions).",
      503,
      "AI_AUTH_ERROR",
      false
    );
  }
  if (e.status === 429 || lower.includes("resource_exhausted")) {
    return new AgentExecutionError(
      "AI rate limit or quota reached. Please wait a moment and try again.",
      429,
      "AI_RATE_LIMITED",
      true
    );
  }
  if (lower.includes("timed out") || lower.includes("timeout") || e.status === 504) {
    return new AgentExecutionError(
      "The AI model took too long to respond and timed out safely. Please retry.",
      504,
      "AI_TIMEOUT",
      true
    );
  }
  if (e.status === 400 || lower.includes("invalid_argument")) {
    return new AgentExecutionError(`AI request rejected: ${msg}`, 400, "AI_INVALID_REQUEST", false);
  }
  if (e.status === 404 || lower.includes("not_found")) {
    return new AgentExecutionError(`Configured AI model was not found: ${msg}`, 502, "AI_MODEL_NOT_FOUND", false);
  }
  return new AgentExecutionError(
    `AI upstream request failed: ${msg}`,
    502,
    "AI_UPSTREAM_ERROR",
    isTransientUpstreamError(err)
  );
}

async function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error(`${label} timed out after ${ms}ms`)),
          ms
        );
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function callInteractionWithRetry(
  call: () => Promise<any>,
  timeoutMs: number,
  turnLabel: string
) {
  let lastErr: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      return await withTimeout(call(), timeoutMs, turnLabel);
    } catch (err) {
      lastErr = err;
      if (attempt === 0 && isTransientUpstreamError(err)) {
        const delayMs = 600;
        console.warn(`[agent] transient error on ${turnLabel}, retrying in ${delayMs}ms:`, err instanceof Error ? err.message : String(err));
        await new Promise((r) => setTimeout(r, delayMs));
        continue;
      }
      throw err;
    }
  }
  throw lastErr;
}

export async function runGrowthAgent(params: {
  prompt: string;
  mode?: AgentRunRecord["mode"];
}): Promise<AgentRunRecord> {
  const startedAt = Date.now();
  const TOTAL_DEADLINE_MS = 55000;
  const PER_TURN_TIMEOUT_MS = 22000;

  let clientInfo: ReturnType<typeof getGenAiClient>;
  try {
    clientInfo = getGenAiClient();
  } catch (err) {
    throw classifyUpstreamError(err);
  }

  const { ai, provider, model } = clientInfo;
  const traces: AgentToolTrace[] = [];
  const MAX_TOOL_TURNS = 5;

  // Stateless step replay (store: false) preserves thought signatures & tool steps across turns
  const conversationInput: Array<Record<string, unknown>> = [
    {
      type: "user_input",
      content: [{ type: "text", text: params.prompt }],
    },
  ];

  let finalAnswer = "";
  let turnsCompleted = 0;

  try {
    for (let turn = 0; turn < MAX_TOOL_TURNS; turn++) {
      const remainingMs = TOTAL_DEADLINE_MS - (Date.now() - startedAt);
      if (remainingMs < 3000) {
        throw new AgentExecutionError(
          "Agent reached the safe execution deadline before completing synthesis.",
          504,
          "AI_DEADLINE_EXCEEDED",
          true
        );
      }

      const interaction = await callInteractionWithRetry(
        () =>
          ai.interactions.create({
            model,
            input: conversationInput as never,
            system_instruction: SYSTEM_INSTRUCTION,
            tools: AGENT_TOOLS,
            store: false,
            generation_config: {
              thinking_level: "low",
            },
          }),
        Math.min(PER_TURN_TIMEOUT_MS, remainingMs),
        `Gemini turn ${turn + 1}`
      );
      turnsCompleted++;

      const steps = (interaction.steps ?? []).filter(Boolean) as Array<Record<string, unknown>>;
      for (const step of steps) {
        conversationInput.push(step);
      }

      const functionCalls = steps.filter((step) => step.type === "function_call");
      if (functionCalls.length === 0) {
        finalAnswer = extractTextFromInteraction(interaction);
        break;
      }

      const resultSteps = functionCalls.map((call, idx) => {
        const toolStart = Date.now();
        const callName = typeof call.name === "string" ? call.name : "unknown_tool";
        const callId = typeof call.id === "string" && call.id ? call.id : `${callName}_${turn}_${idx}`;
        const rawArgs = parseToolArgs(call.arguments);
        try {
          const { output, trace } = executeTool(callName, rawArgs);
          traces.push({
            id: `trace-${crypto.randomUUID().slice(0, 8)}`,
            timestamp: new Date().toISOString(),
            ...trace,
            durationMs: Date.now() - toolStart,
          });
          return {
            type: "function_result" as const,
            call_id: callId,
            name: callName,
            result: JSON.stringify(output),
          };
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          traces.push({
            id: `trace-${crypto.randomUUID().slice(0, 8)}`,
            timestamp: new Date().toISOString(),
            toolName: callName,
            arguments: rawArgs,
            resultSummary: `Tool execution error: ${msg}`,
            keyMetrics: { error: "true" },
            decisionJustification: "Returned structured error back to model for recovery.",
            durationMs: Date.now() - toolStart,
          });
          return {
            type: "function_result" as const,
            call_id: callId,
            name: callName,
            result: JSON.stringify({ error: msg }),
          };
        }
      });

      for (const rs of resultSteps) {
        conversationInput.push(rs);
      }
    }

    // If all tool turns were used without final prose, issue one tool-free synthesis turn
    if (!finalAnswer) {
      const remainingMs = Math.max(8000, TOTAL_DEADLINE_MS - (Date.now() - startedAt));
      conversationInput.push({
        type: "user_input",
        content: [
          {
            type: "text",
            text: "Synthesize your final response now using only the tool results already retrieved.",
          },
        ],
      });
      const finalInteraction = await callInteractionWithRetry(
        () =>
          ai.interactions.create({
            model,
            input: conversationInput as never,
            system_instruction: SYSTEM_INSTRUCTION,
            store: false,
            generation_config: { thinking_level: "low" },
          }),
        Math.min(PER_TURN_TIMEOUT_MS, remainingMs),
        "Gemini final synthesis turn"
      );
      turnsCompleted++;
      finalAnswer = extractTextFromInteraction(finalInteraction);
    }
  } catch (err) {
    console.error("[agent] execution failed", {
      provider,
      model,
      turnsCompleted,
      toolCalls: traces.length,
      elapsedMs: Date.now() - startedAt,
      error: err instanceof Error ? err.message : String(err),
    });
    throw classifyUpstreamError(err);
  }

  if (!finalAnswer) {
    throw new AgentExecutionError(
      "The agent completed tool execution without producing a final synthesis. Please retry with a more specific prompt.",
      502,
      "AI_EMPTY_OUTPUT",
      true
    );
  }

  const runRecord: AgentRunRecord = {
    id: `run-${crypto.randomUUID().slice(0, 8)}`,
    timestamp: new Date().toISOString(),
    prompt: params.prompt,
    mode: params.mode ?? "general",
    model,
    provider,
    answer: finalAnswer,
    evidenceSummary: buildEvidenceSummary(traces),
    traces,
    durationMs: Date.now() - startedAt,
  };

  try {
    saveAgentRun(runRecord);
  } catch (persistErr) {
    console.warn("[agent] failed to persist audit run:", persistErr instanceof Error ? persistErr.message : String(persistErr));
  }

  console.info("[agent] execution succeeded", {
    runId: runRecord.id,
    provider,
    model,
    turnsCompleted,
    toolCalls: traces.length,
    durationMs: runRecord.durationMs,
  });

  return runRecord;
}
