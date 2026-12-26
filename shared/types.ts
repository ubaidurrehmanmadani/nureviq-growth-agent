export type MerchantCategory = "Restaurant" | "Salon" | "Clothing Store";

export interface Merchant {
  id: string;
  name: string;
  category: MerchantCategory;
  neighborhood: string;
  cogsRatio: number; // direct cost as % of gross order value
  overheadRatio: number; // operating expense ratio
  minProfitMargin: number; // strict floor margin (e.g., 0.20 = 20%)
  maxAllowedDiscount: number; // merchant discount ceiling (e.g., 0.25 = 25%)
  avgPrepCostPkr: number; // per-order fulfillment cost
  baselineMonthlyRevenuePkr: number;
  maxCapacityOrdersPerMonth: number;
}

export type CustomerChannel = "App" | "Walk-in" | "Referral" | "Social";

export interface Customer {
  id: string;
  name: string;
  neighborhood: string;
  signupDate: string; // YYYY-MM-DD
  preferredMerchantId: string;
  channel: CustomerChannel;
  consentForOffers: boolean; // synthetic simulation flag only
}

export interface Offer {
  id: string;
  merchantId: string;
  code: string;
  title: string;
  discountPercent: number; // 0 to 100
  validDays: "weekend" | "weekday" | "all";
  minSpendPkr: number;
  startDate: string;
  endDate: string;
  status: "Active" | "Expired";
  redemptionCap: number;
}

export type WeatherCondition = "Clear" | "Cool" | "Light Rain" | "Haze";

export interface Transaction {
  id: string;
  customerId: string;
  merchantId: string;
  date: string; // YYYY-MM-DD
  monthKey: string; // YYYY-MM
  dayOfWeek: number; // 0=Sun..6=Sat
  isWeekend: boolean;
  grossAmountPkr: number;
  discountPercent: number;
  discountAmountPkr: number;
  netAmountPkr: number;
  cogsPkr: number;
  overheadPkr: number;
  profitPkr: number;
  offerId: string | null;
  campaignId: string | null;
  channel: CustomerChannel;
  weatherCondition: WeatherCondition;
}

export interface DailyContext {
  date: string;
  monthKey: string;
  isWeekend: boolean;
  weatherCondition: WeatherCondition;
  notes: string;
}

export interface HistoricalCampaign {
  id: string;
  name: string;
  merchantIds: string[];
  targetSegment: CustomerSegmentName;
  offerId: string;
  discountPercent: number;
  budgetPkr: number;
  spendPkr: number;
  startDate: string;
  endDate: string;
  redemptions: number;
  attributedRevenuePkr: number;
  incrementalRevenuePkr: number;
  actualProfitMargin: number;
  status: "Completed";
  summary: string;
}

export type CustomerSegmentName =
  | "Loyal"
  | "High-Value"
  | "At-Risk"
  | "Price-Sensitive"
  | "Developing";

export interface CustomerMetrics {
  customerId: string;
  name: string;
  neighborhood: string;
  preferredMerchantId: string;
  preferredMerchantName: string;
  channel: CustomerChannel;
  totalOrders: number;
  totalSpendPkr: number;
  avgOrderValuePkr: number;
  lastOrderDate: string;
  recencyDays: number;
  discountedOrders: number;
  discountRate: number;
  weekendOrders: number;
  weekdayOrders: number;
  uniqueMerchants: number;
  segment: CustomerSegmentName;
  secondaryFlags: string[];
  selectionReason: string;
}

export interface SegmentSummary {
  segment: CustomerSegmentName;
  customerCount: number;
  sharePercent: number;
  totalSpendPkr: number;
  avgSpendPkr: number;
  avgOrders: number;
  avgRecencyDays: number;
  avgDiscountRate: number;
  weekendOrderShare: number;
  selectionRule: string;
  recommendedAction: string;
}

export type CampaignStatus =
  | "Draft"
  | "Awaiting Approval"
  | "Approved"
  | "Rejected"
  | "Revision Required";

export interface MerchantAllocation {
  merchantId: string;
  merchantName: string;
  category: MerchantCategory;
  budgetPkr: number;
  discountPercent: number;
  maxAllowedDiscountPercent: number;
  minProfitMarginPercent: number;
  expectedRedemptions: number;
  baselineAvgOrderPkr: number;
  estimatedGrossRevenuePkr: number;
  expectedCustomerSavingsPkr: number;
  estimatedNetRevenuePkr: number;
  estimatedCostPkr: number;
  estimatedProfitPkr: number;
  projectedProfitMarginPercent: number;
  projectedRoiMultiple: number;
  constraintsPassed: boolean;
  constraintNotes: string[];
}

export interface CampaignOption {
  id: string;
  label: string;
  strategyType: "Balanced Retention" | "Margin Protection" | "Recovery Burst" | "Custom";
  targetAudience: CustomerSegmentName[];
  targetAudienceSize: number;
  totalBudgetPkr: number;
  allocatedBudgetPkr: number;
  unallocatedBudgetPkr: number;
  weightedDiscountPercent: number;
  estimatedRevenuePkr: number;
  expectedCustomerSavingsPkr: number;
  projectedProfitPkr: number;
  projectedProfitMarginPercent: number;
  feasible: boolean;
  infeasibilityReasons: string[];
  merchantAllocations: MerchantAllocation[];
  assumptions: string[];
  risks: string[];
  justification: string;
  historicalBasisNote: string;
}

export interface ApprovalRecord {
  timestamp: string;
  action: "Created" | "Submitted" | "Approved" | "Rejected" | "Revision Requested" | "Replanned";
  actor: string;
  note: string;
  previousStatus?: CampaignStatus;
  newStatus: CampaignStatus;
}

export interface WorkflowCampaign {
  id: string;
  name: string;
  status: CampaignStatus;
  createdAt: string;
  updatedAt: string;
  scenarioLabel: string;
  option: CampaignOption;
  history: ApprovalRecord[];
  reviewerNote?: string;
}

export interface ReplanConstraints {
  totalBudgetPkr: number;
  merchantOverrides?: Record<
    string,
    {
      maxAllowedDiscountPercent?: number;
      minProfitMarginPercent?: number;
      excluded?: boolean;
    }
  >;
  targetSegments?: CustomerSegmentName[];
  scenarioName?: string;
}

export interface ReplanComparison {
  feasible: boolean;
  baseline: CampaignOption;
  revised: CampaignOption;
  budgetDeltaPkr: number;
  revenueDeltaPkr: number;
  savingsDeltaPkr: number;
  profitDeltaPkr: number;
  marginDeltaPts: number;
  merchantDeltas: Array<{
    merchantId: string;
    merchantName: string;
    budgetBefore: number;
    budgetAfter: number;
    discountBefore: number;
    discountAfter: number;
    marginBefore: number;
    marginAfter: number;
    revenueBefore: number;
    revenueAfter: number;
    constraintStatus: string;
  }>;
  summary: string;
}

export interface AgentToolTrace {
  id: string;
  timestamp: string;
  toolName: string;
  arguments: Record<string, unknown>;
  resultSummary: string;
  keyMetrics: Record<string, string | number>;
  decisionJustification: string;
  durationMs: number;
}

export interface AgentRunRecord {
  id: string;
  timestamp: string;
  prompt: string;
  mode: "diagnosis" | "planning" | "replanning" | "general";
  model: string;
  provider: "gemini-api" | "vertex-ai";
  answer: string;
  evidenceSummary: {
    historicalFacts: string[];
    rejectedCorrelations: string[];
    insufficientDataFlags: string[];
    projections: string[];
  };
  traces: AgentToolTrace[];
  durationMs: number;
}
