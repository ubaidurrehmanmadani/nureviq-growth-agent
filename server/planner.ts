import type {
  CampaignOption,
  CustomerSegmentName,
  Merchant,
  MerchantAllocation,
  ReplanComparison,
  ReplanConstraints,
  Transaction,
} from "../shared/types.ts";
import { round2 } from "./analytics.ts";
import type { SegmentSummary } from "../shared/types.ts";

export interface AllocationInput {
  merchantId: string;
  budgetPkr: number;
  discountPercent: number;
}

export interface PlanValidationOptions {
  totalBudgetPkr: number;
  merchantOverrides?: ReplanConstraints["merchantOverrides"];
}

/**
 * Deterministic maximum sustainable discount before violating a merchant's minimum profit margin.
 * Profit = Gross*(1 - d) - Gross*(cogsRatio + overheadRatio)
 * NetRevenue = Gross*(1 - d)
 * Margin = Profit / NetRevenue = 1 - (cogsRatio + overheadRatio) / (1 - d)
 * Requiring Margin >= minProfitMargin  =>  (1 - d) >= (cogsRatio + overheadRatio) / (1 - minProfitMargin)
 */
export function computeMaxMarginSafeDiscountPercent(
  cogsRatio: number,
  overheadRatio: number,
  minProfitMargin: number
): number {
  const costRatio = cogsRatio + overheadRatio;
  if (minProfitMargin >= 1) return 0;
  const minNetFactor = costRatio / (1 - minProfitMargin);
  const rawMaxDiscount = (1 - minNetFactor) * 100;
  return Math.max(0, round2(Math.floor(rawMaxDiscount * 10) / 10));
}

function getMerchantHistoricalAov(merchantId: string, transactions: Transaction[]): number {
  const txs = transactions.filter((t) => t.merchantId === merchantId);
  if (txs.length === 0) return 3000;
  return Math.round(txs.reduce((s, t) => s + t.grossAmountPkr, 0) / txs.length);
}

/**
 * Deterministic financial evaluation of a single merchant allocation.
 * Budget represents campaign spend funded for discount subsidy + lightweight outreach.
 * Assumed 72% of campaign budget funds customer discount subsidies, 28% funds promo ops/creative.
 */
export function evaluateMerchantAllocation(
  merchant: Merchant,
  input: AllocationInput,
  transactions: Transaction[],
  override?: { maxAllowedDiscountPercent?: number; minProfitMarginPercent?: number }
): MerchantAllocation {
  const maxAllowedDiscountPercent =
    override?.maxAllowedDiscountPercent ?? round2(merchant.maxAllowedDiscount * 100);
  const minProfitMarginPercent =
    override?.minProfitMarginPercent ?? round2(merchant.minProfitMargin * 100);

  const baselineAvgOrderPkr = getMerchantHistoricalAov(merchant.id, transactions);
  const discountRate = Math.max(0, Math.min(0.95, input.discountPercent / 100));
  const effectiveSubsidyBudgetPkr = Math.round(input.budgetPkr * 0.72);
  const opsCostPkr = Math.max(0, Math.round(input.budgetPkr - effectiveSubsidyBudgetPkr));

  const perOrderSavings = Math.max(1, Math.round(baselineAvgOrderPkr * discountRate));
  const rawRedemptions =
    input.budgetPkr <= 0
      ? 0
      : discountRate <= 0
      ? Math.round(input.budgetPkr / 350) // value-add perk cost proxy
      : Math.floor(effectiveSubsidyBudgetPkr / perOrderSavings);

  const expectedRedemptions = Math.min(merchant.maxCapacityOrdersPerMonth, rawRedemptions);
  const estimatedGrossRevenuePkr = expectedRedemptions * baselineAvgOrderPkr;
  const expectedCustomerSavingsPkr = Math.round(estimatedGrossRevenuePkr * discountRate);
  const estimatedNetRevenuePkr = estimatedGrossRevenuePkr - expectedCustomerSavingsPkr;
  const merchantUnitCostPkr = Math.round(
    estimatedGrossRevenuePkr * (merchant.cogsRatio + merchant.overheadRatio)
  );
  // Total cost includes merchant direct COGS/overhead + campaign operations share
  const estimatedCostPkr = merchantUnitCostPkr + opsCostPkr;
  const estimatedProfitPkr = estimatedNetRevenuePkr - estimatedCostPkr;
  const projectedProfitMarginPercent =
    estimatedNetRevenuePkr > 0
      ? round2((estimatedProfitPkr / estimatedNetRevenuePkr) * 100)
      : 0;
  const projectedRoiMultiple =
    input.budgetPkr > 0 ? round2(estimatedNetRevenuePkr / input.budgetPkr) : 0;

  const constraintNotes: string[] = [];
  let constraintsPassed = true;

  if (input.budgetPkr < 0) {
    constraintsPassed = false;
    constraintNotes.push("Budget allocation cannot be negative.");
  }
  if (input.discountPercent > maxAllowedDiscountPercent + 0.001) {
    constraintsPassed = false;
    constraintNotes.push(
      `Discount ${input.discountPercent}% exceeds merchant cap of ${maxAllowedDiscountPercent}%.`
    );
  }
  const marginSafeMax = computeMaxMarginSafeDiscountPercent(
    merchant.cogsRatio,
    merchant.overheadRatio,
    minProfitMarginPercent / 100
  );
  if (input.budgetPkr > 0 && projectedProfitMarginPercent < minProfitMarginPercent - 0.01) {
    constraintsPassed = false;
    constraintNotes.push(
      `Projected profit margin ${projectedProfitMarginPercent}% is below minimum ${minProfitMarginPercent}% (margin-safe max discount ~${marginSafeMax}%).`
    );
  }
  if (constraintsPassed) {
    constraintNotes.push(
      `Within ${maxAllowedDiscountPercent}% discount cap and above ${minProfitMarginPercent}% margin floor.`
    );
  }

  return {
    merchantId: merchant.id,
    merchantName: merchant.name,
    category: merchant.category,
    budgetPkr: Math.round(input.budgetPkr),
    discountPercent: round2(input.discountPercent),
    maxAllowedDiscountPercent,
    minProfitMarginPercent,
    expectedRedemptions,
    baselineAvgOrderPkr,
    estimatedGrossRevenuePkr,
    expectedCustomerSavingsPkr,
    estimatedNetRevenuePkr,
    estimatedCostPkr,
    estimatedProfitPkr,
    projectedProfitMarginPercent,
    projectedRoiMultiple,
    constraintsPassed,
    constraintNotes,
  };
}

export function evaluateCampaignOption(params: {
  id: string;
  label: string;
  strategyType: CampaignOption["strategyType"];
  targetAudience: CustomerSegmentName[];
  segmentSummaries: SegmentSummary[];
  allocations: AllocationInput[];
  merchants: Merchant[];
  transactions: Transaction[];
  validation: PlanValidationOptions;
  assumptions: string[];
  risks: string[];
  justification: string;
  historicalBasisNote: string;
}): CampaignOption {
  const merchantMap = new Map(params.merchants.map((m) => [m.id, m]));
  const evaluated: MerchantAllocation[] = params.allocations
    .filter((a) => merchantMap.has(a.merchantId))
    .map((a) => {
      const m = merchantMap.get(a.merchantId)!;
      const override = params.validation.merchantOverrides?.[m.id];
      return evaluateMerchantAllocation(m, a, params.transactions, override);
    });

  const allocatedBudgetPkr = evaluated.reduce((s, a) => s + a.budgetPkr, 0);
  const unallocatedBudgetPkr = Math.round(params.validation.totalBudgetPkr - allocatedBudgetPkr);
  const estimatedRevenuePkr = evaluated.reduce((s, a) => s + a.estimatedNetRevenuePkr, 0);
  const expectedCustomerSavingsPkr = evaluated.reduce(
    (s, a) => s + a.expectedCustomerSavingsPkr,
    0
  );
  const projectedProfitPkr = evaluated.reduce((s, a) => s + a.estimatedProfitPkr, 0);
  const projectedProfitMarginPercent =
    estimatedRevenuePkr > 0 ? round2((projectedProfitPkr / estimatedRevenuePkr) * 100) : 0;

  const weightedDiscountPercent =
    allocatedBudgetPkr > 0
      ? round2(
          evaluated.reduce((s, a) => s + a.discountPercent * a.budgetPkr, 0) /
            allocatedBudgetPkr
        )
      : 0;

  const targetAudienceSize = params.segmentSummaries
    .filter((s) => params.targetAudience.includes(s.segment))
    .reduce((sum, s) => sum + s.customerCount, 0);

  const infeasibilityReasons: string[] = [];
  if (allocatedBudgetPkr > params.validation.totalBudgetPkr + 1) {
    infeasibilityReasons.push(
      `Allocated budget PKR ${allocatedBudgetPkr.toLocaleString()} exceeds total budget PKR ${params.validation.totalBudgetPkr.toLocaleString()}.`
    );
  }
  if (params.validation.totalBudgetPkr <= 0) {
    infeasibilityReasons.push("Total campaign budget must be greater than PKR 0.");
  }
  for (const a of evaluated) {
    if (!a.constraintsPassed) {
      for (const note of a.constraintNotes) {
        infeasibilityReasons.push(`${a.merchantName}: ${note}`);
      }
    }
  }

  return {
    id: params.id,
    label: params.label,
    strategyType: params.strategyType,
    targetAudience: params.targetAudience,
    targetAudienceSize,
    totalBudgetPkr: Math.round(params.validation.totalBudgetPkr),
    allocatedBudgetPkr,
    unallocatedBudgetPkr,
    weightedDiscountPercent,
    estimatedRevenuePkr,
    expectedCustomerSavingsPkr,
    projectedProfitPkr,
    projectedProfitMarginPercent,
    feasible: infeasibilityReasons.length === 0,
    infeasibilityReasons,
    merchantAllocations: evaluated,
    assumptions: params.assumptions,
    risks: params.risks,
    justification: params.justification,
    historicalBasisNote: params.historicalBasisNote,
  };
}

function clampDiscountToMerchant(
  merchant: Merchant,
  desiredDiscount: number,
  override?: { maxAllowedDiscountPercent?: number; minProfitMarginPercent?: number }
): { discount: number; feasible: boolean; reason?: string } {
  const cap = override?.maxAllowedDiscountPercent ?? round2(merchant.maxAllowedDiscount * 100);
  const minMargin =
    override?.minProfitMarginPercent ?? round2(merchant.minProfitMargin * 100);
  const marginSafeMax = computeMaxMarginSafeDiscountPercent(
    merchant.cogsRatio,
    merchant.overheadRatio,
    minMargin / 100
  );
  // Leave a small margin buffer so campaign ops share doesn't dip below floor
  const effectiveMax = Math.max(0, Math.min(cap, round2(marginSafeMax - 1.5)));
  if (marginSafeMax < 0.5 || minMargin >= 100 - (merchant.cogsRatio + merchant.overheadRatio) * 100) {
    return {
      discount: 0,
      feasible: false,
      reason: `${merchant.name} minimum margin (${minMargin}%) leaves zero headroom above fixed COGS+overhead (${round2((merchant.cogsRatio + merchant.overheadRatio) * 100)}%).`,
    };
  }
  return {
    discount: Math.max(5, Math.min(desiredDiscount, effectiveMax)),
    feasible: true,
  };
}

export function buildBaselineCompetitionPlan(
  merchants: Merchant[],
  transactions: Transaction[],
  segmentSummaries: SegmentSummary[],
  totalBudgetPkr = 50000
): CampaignOption {
  // Initial competition scenario: Restaurant, Salon, Clothing Store, PKR 50,000
  const allocs: AllocationInput[] = [
    { merchantId: "m-rest", budgetPkr: Math.round(totalBudgetPkr * 0.4), discountPercent: 18 },
    { merchantId: "m-salon", budgetPkr: Math.round(totalBudgetPkr * 0.36), discountPercent: 18 },
    {
      merchantId: "m-cloth",
      budgetPkr:
        totalBudgetPkr -
        Math.round(totalBudgetPkr * 0.4) -
        Math.round(totalBudgetPkr * 0.36),
      discountPercent: 15,
    },
  ];
  return evaluateCampaignOption({
    id: "opt-baseline-50k",
    label: "Option A: Balanced Weekend Recovery (Initial PKR 50,000)",
    strategyType: "Balanced Retention",
    targetAudience: ["Loyal", "At-Risk"],
    segmentSummaries,
    allocations: allocs,
    merchants,
    transactions,
    validation: { totalBudgetPkr },
    assumptions: [
      "Projected redemptions use historical AOV per merchant from Oct–Dec 2026 transactions.",
      "72% of campaign budget funds customer discount subsidies; 28% covers outreach and creative.",
      "Targets Loyal & At-Risk customers most impacted by the Oct 31 weekend bundle expiry.",
    ],
    risks: [
      "Restaurant and Salon 18% discounts reduce per-order margin cushion if ops costs overrun.",
      "At-Risk win-back rates are projected and not guaranteed without real delivery testing.",
    ],
    justification:
      "Direct response to the measured November weekend drop-off at Restaurant and Salon (40% / 36% share) while keeping Clothing Store supported at a lower 15% discount.",
    historicalBasisNote:
      "Historical fact: October's 18% weekend bundle campaign generated 92 redemptions at 27.4% actual margin. Revenue/profit numbers below are deterministic projections.",
  });
}

export function generateCampaignOptions(params: {
  merchants: Merchant[];
  transactions: Transaction[];
  segmentSummaries: SegmentSummary[];
  constraints: ReplanConstraints;
}): CampaignOption[] {
  const { merchants, transactions, segmentSummaries, constraints } = params;
  const budget = constraints.totalBudgetPkr;
  const overrides = constraints.merchantOverrides ?? {};
  const targetSegments = constraints.targetSegments ?? ["Loyal", "At-Risk"];

  const activeMerchants = merchants.filter((m) => !overrides[m.id]?.excluded);
  if (activeMerchants.length === 0) {
    return [
      evaluateCampaignOption({
        id: "opt-infeasible-none",
        label: "No Eligible Merchants",
        strategyType: "Custom",
        targetAudience: targetSegments,
        segmentSummaries,
        allocations: [],
        merchants,
        transactions,
        validation: { totalBudgetPkr: budget, merchantOverrides: overrides },
        assumptions: [],
        risks: ["All merchants were excluded from the campaign."],
        justification: "No feasible allocation exists because zero merchants remain eligible.",
        historicalBasisNote: "Constraint check executed against merchant catalog.",
      }),
    ];
  }

  // Option A: Balanced Recovery (heavier weight on Restaurant & Salon where Nov weekend drop happened)
  const rawWeightsA: Record<string, number> = {
    "m-rest": 0.42,
    "m-salon": 0.34,
    "m-cloth": 0.24,
  };
  const weightSumA = activeMerchants.reduce((s, m) => s + (rawWeightsA[m.id] ?? 0.33), 0);
  const allocsA: AllocationInput[] = [];
  let remainingA = budget;

  activeMerchants.forEach((m, idx) => {
    const share = (rawWeightsA[m.id] ?? 0.33) / weightSumA;
    const mBudget = idx === activeMerchants.length - 1 ? remainingA : Math.round(budget * share);
    remainingA -= mBudget;
    const desired = m.id === "m-rest" ? 16 : m.id === "m-salon" ? 15 : 15;
    const clamped = clampDiscountToMerchant(m, desired, overrides[m.id]);
    allocsA.push({ merchantId: m.id, budgetPkr: mBudget, discountPercent: clamped.discount });
  });

  // Option B: Margin Protection (lower discounts, higher Clothing/Restaurant share for volume & margin floor safety)
  const rawWeightsB: Record<string, number> = {
    "m-rest": 0.38,
    "m-salon": 0.28,
    "m-cloth": 0.34,
  };
  const weightSumB = activeMerchants.reduce((s, m) => s + (rawWeightsB[m.id] ?? 0.33), 0);
  const allocsB: AllocationInput[] = [];
  let remainingB = budget;

  activeMerchants.forEach((m, idx) => {
    const share = (rawWeightsB[m.id] ?? 0.33) / weightSumB;
    const mBudget = idx === activeMerchants.length - 1 ? remainingB : Math.round(budget * share);
    remainingB -= mBudget;
    const desired = m.id === "m-rest" ? 12 : m.id === "m-salon" ? 12 : 13;
    const clamped = clampDiscountToMerchant(m, desired, overrides[m.id]);
    allocsB.push({ merchantId: m.id, budgetPkr: mBudget, discountPercent: clamped.discount });
  });

  const optA = evaluateCampaignOption({
    id: `opt-balanced-${budget}`,
    label: "Option A: Balanced Weekend Recovery",
    strategyType: "Balanced Retention",
    targetAudience: targetSegments,
    segmentSummaries,
    allocations: allocsA,
    merchants,
    transactions,
    validation: { totalBudgetPkr: budget, merchantOverrides: overrides },
    assumptions: [
      "Replicates expired October weekend bundle structure using constraint-capped discounts.",
      "72% subsidy / 28% outreach budget split applied identically across merchants.",
      "Uses historical merchant AOV from 658+ synthetic transactions.",
    ],
    risks: [
      "Tighter discount cap on Salon lowers per-order incentive vs October's 18% offer.",
      "Redemption volume projections assume normal Peshawar weekend demand.",
    ],
    justification:
      "Allocates 76% of funds to Restaurant and Salon to directly recover the measured November weekend drop while strictly honoring every merchant discount cap and minimum margin.",
    historicalBasisNote:
      "Historical fact: Oct–Dec transactions show Restaurant & Salon account for the entire weekend drop. Option metrics are deterministic projections.",
  });

  const optB = evaluateCampaignOption({
    id: `opt-margin-${budget}`,
    label: "Option B: Margin Protection & High-AOV Mix",
    strategyType: "Margin Protection",
    targetAudience: targetSegments.includes("High-Value")
      ? targetSegments
      : ["High-Value", "Loyal"],
    segmentSummaries,
    allocations: allocsB,
    merchants,
    transactions,
    validation: { totalBudgetPkr: budget, merchantOverrides: overrides },
    assumptions: [
      "Lower discount percentages (12–13%) extend the fixed PKR budget across more redemptions.",
      "Shifts extra share to Clothing Store due to higher AOV and wider discount margin headroom.",
      "Assumes High-Value and Loyal customers convert with smaller incentives.",
    ],
    risks: [
      "12% discount may be less compelling for Price-Sensitive or churned At-Risk diners.",
      "Lower Salon share could slow weekend booking recovery compared to Option A.",
    ],
    justification:
      "Maximizes projected total profit margin and redemption reach under tighter budget constraints by avoiding deep discounting.",
    historicalBasisNote:
      "Historical fact: Dec 20% clearance earned 21.4% margin vs 25.8% on Oct 15% Autumn Pret Launch. Option metrics are deterministic projections.",
  });

  return [optA, optB];
}

export function compareReplan(params: {
  merchants: Merchant[];
  transactions: Transaction[];
  segmentSummaries: SegmentSummary[];
  baseline: CampaignOption;
  constraints: ReplanConstraints;
}): ReplanComparison {
  const options = generateCampaignOptions({
    merchants: params.merchants,
    transactions: params.transactions,
    segmentSummaries: params.segmentSummaries,
    constraints: params.constraints,
  });

  // Prefer Option A (Balanced) if feasible, else Option B if feasible, else Option A with explicit infeasibility
  const revised =
    options.find((o) => o.feasible) ?? options[0];

  const baseByM = new Map(params.baseline.merchantAllocations.map((a) => [a.merchantId, a]));
  const revByM = new Map(revised.merchantAllocations.map((a) => [a.merchantId, a]));

  const merchantDeltas = params.merchants.map((m) => {
    const b = baseByM.get(m.id);
    const r = revByM.get(m.id);
    return {
      merchantId: m.id,
      merchantName: m.name,
      budgetBefore: b?.budgetPkr ?? 0,
      budgetAfter: r?.budgetPkr ?? 0,
      discountBefore: b?.discountPercent ?? 0,
      discountAfter: r?.discountPercent ?? 0,
      marginBefore: b?.projectedProfitMarginPercent ?? 0,
      marginAfter: r?.projectedProfitMarginPercent ?? 0,
      revenueBefore: b?.estimatedNetRevenuePkr ?? 0,
      revenueAfter: r?.estimatedNetRevenuePkr ?? 0,
      constraintStatus: !r
        ? "Excluded"
        : r.constraintsPassed
        ? "Passed"
        : "Violated",
    };
  });

  const summary = revised.feasible
    ? `Feasible plan computed under PKR ${params.constraints.totalBudgetPkr.toLocaleString()} budget. Budget changed by PKR ${(revised.allocatedBudgetPkr - params.baseline.allocatedBudgetPkr).toLocaleString()}, projected revenue shifted by PKR ${(revised.estimatedRevenuePkr - params.baseline.estimatedRevenuePkr).toLocaleString()}, and overall projected margin changed by ${round2(revised.projectedProfitMarginPercent - params.baseline.projectedProfitMarginPercent)} percentage points while meeting all merchant discount caps and minimum margins.`
    : `No feasible solution satisfies all active constraints: ${revised.infeasibilityReasons.join(" ")}`;

  return {
    feasible: revised.feasible,
    baseline: params.baseline,
    revised,
    budgetDeltaPkr: revised.allocatedBudgetPkr - params.baseline.allocatedBudgetPkr,
    revenueDeltaPkr: revised.estimatedRevenuePkr - params.baseline.estimatedRevenuePkr,
    savingsDeltaPkr:
      revised.expectedCustomerSavingsPkr - params.baseline.expectedCustomerSavingsPkr,
    profitDeltaPkr: revised.projectedProfitPkr - params.baseline.projectedProfitPkr,
    marginDeltaPts: round2(
      revised.projectedProfitMarginPercent - params.baseline.projectedProfitMarginPercent
    ),
    merchantDeltas,
    summary,
  };
}
