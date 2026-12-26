import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type {
  AgentRunRecord,
  ApprovalRecord,
  CampaignStatus,
  Customer,
  DailyContext,
  HistoricalCampaign,
  Merchant,
  Offer,
  Transaction,
  WorkflowCampaign,
} from "../shared/types.ts";
import type { DatasetSnapshot } from "./analytics.ts";
import { buildBaselineCompetitionPlan, generateCampaignOptions } from "./planner.ts";
import { segmentCustomers } from "./segmentation.ts";

const DATA_DIR = path.resolve(process.cwd(), "data");
const WORKFLOW_FILE = path.join(DATA_DIR, "workflow_campaigns.json");
const AGENT_RUNS_FILE = path.join(DATA_DIR, "agent_runs.json");

function readJson<T>(filePath: string): T {
  const raw = fs.readFileSync(filePath, "utf-8");
  return JSON.parse(raw) as T;
}

function writeJsonAtomic(filePath: string, data: unknown): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.${crypto.randomUUID()}.tmp`;
  try {
    fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), "utf-8");
    fs.renameSync(tmpPath, filePath);
  } catch (err) {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {
      // ignore cleanup errors
    }
    throw err;
  }
}

let cachedDataset: DatasetSnapshot | null = null;

export function getDataset(): DatasetSnapshot {
  if (!cachedDataset) {
    cachedDataset = {
      merchants: readJson<Merchant[]>(path.join(DATA_DIR, "merchants.json")),
      customers: readJson<Customer[]>(path.join(DATA_DIR, "customers.json")),
      offers: readJson<Offer[]>(path.join(DATA_DIR, "offers.json")),
      transactions: readJson<Transaction[]>(path.join(DATA_DIR, "transactions.json")),
      historicalCampaigns: readJson<HistoricalCampaign[]>(path.join(DATA_DIR, "campaigns.json")),
      dailyContext: readJson<DailyContext[]>(path.join(DATA_DIR, "daily_context.json")),
    };
  }
  return cachedDataset;
}

function seedInitialWorkflowCampaigns(): WorkflowCampaign[] {
  const data = getDataset();
  const seg = segmentCustomers(data.customers, data.transactions, data.merchants);
  const baseline = buildBaselineCompetitionPlan(
    data.merchants,
    data.transactions,
    seg.summaries,
    50000
  );
  const revisedOptions = generateCampaignOptions({
    merchants: data.merchants,
    transactions: data.transactions,
    segmentSummaries: seg.summaries,
    constraints: {
      totalBudgetPkr: 40000,
      merchantOverrides: {
        "m-salon": { maxAllowedDiscountPercent: 15 },
      },
      targetSegments: ["Loyal", "At-Risk"],
      scenarioName: "Budget Cut (PKR 40k) + Salon 15% Cap",
    },
  });

  const now = new Date().toISOString();
  return [
    {
      id: "wcamp-001",
      name: "Weekend Recovery — Initial PKR 50,000 Plan",
      status: "Awaiting Approval",
      createdAt: now,
      updatedAt: now,
      scenarioLabel: "Initial Competition Scenario (PKR 50,000)",
      option: baseline,
      history: [
        {
          timestamp: now,
          action: "Created",
          actor: "Planner Engine",
          note: "Generated deterministic baseline across Restaurant, Salon, and Clothing Store.",
          newStatus: "Draft",
        },
        {
          timestamp: now,
          action: "Submitted",
          actor: "Growth Operations",
          note: "Submitted for merchant manager review before simulated activation.",
          previousStatus: "Draft",
          newStatus: "Awaiting Approval",
        },
      ],
    },
    {
      id: "wcamp-002",
      name: "Margin Protection — Constrained PKR 40,000 Alternative",
      status: "Draft",
      createdAt: now,
      updatedAt: now,
      scenarioLabel: "Changed Scenario (PKR 40,000 · Salon ≤ 15%)",
      option: revisedOptions[1],
      history: [
        {
          timestamp: now,
          action: "Created",
          actor: "Planner Engine",
          note: "Lower-discount margin-preserving comparison option under reduced budget.",
          newStatus: "Draft",
        },
      ],
    },
  ];
}

export function getWorkflowCampaigns(): WorkflowCampaign[] {
  if (!fs.existsSync(WORKFLOW_FILE)) {
    const seeded = seedInitialWorkflowCampaigns();
    writeJsonAtomic(WORKFLOW_FILE, seeded);
    return seeded;
  }
  return readJson<WorkflowCampaign[]>(WORKFLOW_FILE);
}

export function createWorkflowCampaign(params: {
  name: string;
  scenarioLabel: string;
  option: WorkflowCampaign["option"];
  submitForApproval?: boolean;
}): WorkflowCampaign {
  const list = getWorkflowCampaigns();
  const now = new Date().toISOString();
  const status: CampaignStatus = params.submitForApproval ? "Awaiting Approval" : "Draft";
  const history: ApprovalRecord[] = [
    {
      timestamp: now,
      action: "Created",
      actor: "Campaign Planner",
      note: `Created campaign from ${params.option.label}.`,
      newStatus: "Draft",
    },
  ];
  if (params.submitForApproval) {
    history.push({
      timestamp: now,
      action: "Submitted",
      actor: "Campaign Planner",
      note: "Submitted for human approval prior to simulated launch.",
      previousStatus: "Draft",
      newStatus: "Awaiting Approval",
    });
  }
  const campaign: WorkflowCampaign = {
    id: `wcamp-${String(Date.now()).slice(-6)}`,
    name: params.name,
    status,
    createdAt: now,
    updatedAt: now,
    scenarioLabel: params.scenarioLabel,
    option: params.option,
    history,
  };
  const updated = [campaign, ...list];
  writeJsonAtomic(WORKFLOW_FILE, updated);
  return campaign;
}

const VALID_TRANSITIONS: Record<CampaignStatus, CampaignStatus[]> = {
  Draft: ["Awaiting Approval", "Rejected"],
  "Awaiting Approval": ["Approved", "Rejected", "Revision Required"],
  "Revision Required": ["Awaiting Approval", "Draft", "Rejected"],
  Approved: [],
  Rejected: ["Revision Required", "Draft"],
};

export function transitionWorkflowCampaign(params: {
  id: string;
  targetStatus: CampaignStatus;
  actor: string;
  note: string;
}): WorkflowCampaign {
  const list = getWorkflowCampaigns();
  const idx = list.findIndex((c) => c.id === params.id);
  if (idx === -1) {
    throw new Error(`Campaign ${params.id} not found.`);
  }
  const current = list[idx];
  const allowed = VALID_TRANSITIONS[current.status] ?? [];
  if (!allowed.includes(params.targetStatus)) {
    throw new Error(
      `Invalid status transition from "${current.status}" to "${params.targetStatus}".`
    );
  }
  if (params.targetStatus === "Approved" && !current.option.feasible) {
    throw new Error(
      "Cannot approve an infeasible campaign that violates budget, discount, or profit margin constraints."
    );
  }

  const actionMap: Record<CampaignStatus, ApprovalRecord["action"]> = {
    Draft: "Created",
    "Awaiting Approval": "Submitted",
    Approved: "Approved",
    Rejected: "Rejected",
    "Revision Required": "Revision Requested",
  };

  const now = new Date().toISOString();
  const updatedCampaign: WorkflowCampaign = {
    ...current,
    status: params.targetStatus,
    updatedAt: now,
    reviewerNote: params.note || current.reviewerNote,
    history: [
      ...current.history,
      {
        timestamp: now,
        action: actionMap[params.targetStatus],
        actor: params.actor || "Merchant Reviewer",
        note: params.note || `Moved to ${params.targetStatus}.`,
        previousStatus: current.status,
        newStatus: params.targetStatus,
      },
    ],
  };

  list[idx] = updatedCampaign;
  writeJsonAtomic(WORKFLOW_FILE, list);
  return updatedCampaign;
}

export function getAgentRuns(): AgentRunRecord[] {
  if (!fs.existsSync(AGENT_RUNS_FILE)) {
    return [];
  }
  return readJson<AgentRunRecord[]>(AGENT_RUNS_FILE);
}

export function saveAgentRun(run: AgentRunRecord): void {
  const existing = getAgentRuns();
  const next = [run, ...existing].slice(0, 40);
  writeJsonAtomic(AGENT_RUNS_FILE, next);
}
