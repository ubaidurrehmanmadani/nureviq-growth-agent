import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import {
  computeDashboardOverview,
  computeMerchantPerformance,
  computeWeekendDiagnosis,
} from "../server/analytics.ts";
import {
  createWorkflowCampaign,
  getDataset,
  transitionWorkflowCampaign,
} from "../server/dataStore.ts";
import {
  buildBaselineCompetitionPlan,
  compareReplan,
  computeMaxMarginSafeDiscountPercent,
  evaluateMerchantAllocation,
  generateCampaignOptions,
} from "../server/planner.ts";
import { segmentCustomers } from "../server/segmentation.ts";

const data = getDataset();
const segmented = segmentCustomers(data.customers, data.transactions, data.merchants);

test("Dataset integrity: relational counts and referential IDs", () => {
  assert.ok(data.merchants.length >= 3, "Expected at least 3 merchants");
  assert.ok(data.customers.length >= 100, "Expected at least 100 customers");
  assert.ok(data.transactions.length >= 500, "Expected at least 500 transactions");

  const merchantIds = new Set(data.merchants.map((m) => m.id));
  const customerIds = new Set(data.customers.map((c) => c.id));
  const offerIds = new Set(data.offers.map((o) => o.id));

  for (const tx of data.transactions) {
    assert.ok(merchantIds.has(tx.merchantId), `Invalid merchantId ${tx.merchantId}`);
    assert.ok(customerIds.has(tx.customerId), `Invalid customerId ${tx.customerId}`);
    if (tx.offerId) {
      assert.ok(offerIds.has(tx.offerId), `Invalid offerId ${tx.offerId}`);
    }
    assert.equal(tx.netAmountPkr, tx.grossAmountPkr - tx.discountAmountPkr);
    assert.equal(tx.profitPkr, tx.netAmountPkr - tx.cogsPkr - tx.overheadPkr);
  }
});

test("Sales calculations match raw transaction sums", () => {
  const overview = computeDashboardOverview(data);
  const rawNet = data.transactions.reduce((s, t) => s + t.netAmountPkr, 0);
  const rawProfit = data.transactions.reduce((s, t) => s + t.profitPkr, 0);
  const rawWeekend = data.transactions
    .filter((t) => t.isWeekend)
    .reduce((s, t) => s + t.netAmountPkr, 0);

  assert.equal(overview.kpis.totalSalesPkr, rawNet);
  assert.equal(overview.kpis.totalProfitPkr, rawProfit);
  assert.equal(overview.kpis.weekendSalesPkr, rawWeekend);
  assert.equal(
    overview.kpis.weekendSalesPkr + overview.kpis.weekdaySalesPkr,
    overview.kpis.totalSalesPkr
  );
  assert.equal(overview.kpis.totalOrders, data.transactions.length);

  const merchantPerf = computeMerchantPerformance(data);
  const sumMerchantRev = merchantPerf.reduce((s, m) => s + m.netRevenuePkr, 0);
  assert.equal(sumMerchantRev, rawNet);
});

test("Customer segmentation covers required segments with measurable rules", () => {
  assert.equal(segmented.customers.length, data.customers.length);
  const bySeg = new Map(segmented.summaries.map((s) => [s.segment, s]));

  assert.ok((bySeg.get("Loyal")?.customerCount ?? 0) > 0, "Loyal segment must be populated");
  assert.ok((bySeg.get("High-Value")?.customerCount ?? 0) > 0, "High-Value segment must be populated");
  assert.ok((bySeg.get("At-Risk")?.customerCount ?? 0) > 0, "At-Risk segment must be populated");
  assert.ok(
    (bySeg.get("Price-Sensitive")?.customerCount ?? 0) > 0,
    "Price-Sensitive segment must be populated"
  );

  for (const c of segmented.customers) {
    assert.ok(c.selectionReason.length > 10, "Every customer needs a measurable selection reason");
    if (c.segment === "At-Risk") {
      assert.ok(c.totalOrders >= 2 && c.recencyDays >= 30);
    }
    if (c.segment === "Price-Sensitive") {
      assert.ok(c.totalOrders >= 2 && c.discountRate >= 60);
    }
  }
});

test("Weekend diagnosis identifies offer expiry cause, rejects weather, flags missing data", () => {
  const report = computeWeekendDiagnosis(data);
  assert.ok(
    report.weekendRevenueChangePercent <= -15,
    `Expected ~20% weekend drop, got ${report.weekendRevenueChangePercent}%`
  );
  assert.ok(
    report.weatherConfounderCheck.clearWeatherDropPercent <= -10,
    "Clear-weather November weekends must still show drop to prove weather is misleading"
  );
  assert.ok(
    report.offerExpiryEvidence.octWeekendDiscountedOrders >
      report.offerExpiryEvidence.novWeekendDiscountedOrders * 2
  );
  assert.ok(report.dataLimitations.length >= 3, "Must document missing evidence limitations");
});

test("Campaign comparison produces two feasible options within budget", () => {
  const options = generateCampaignOptions({
    merchants: data.merchants,
    transactions: data.transactions,
    segmentSummaries: segmented.summaries,
    constraints: { totalBudgetPkr: 50000 },
  });
  assert.equal(options.length, 2);
  for (const opt of options) {
    assert.equal(opt.feasible, true, `Option ${opt.label} should be feasible`);
    assert.ok(opt.allocatedBudgetPkr <= 50000);
    assert.ok(opt.estimatedRevenuePkr > 0);
    assert.ok(opt.assumptions.length > 0);
    assert.ok(opt.risks.length > 0);
  }
  assert.ok(
    options[1].projectedProfitMarginPercent >= options[0].projectedProfitMarginPercent,
    "Margin Protection option should maintain equal or higher margin"
  );
});

test("Dynamic replanning: budget cut PKR 50k → PKR 40k and Salon max discount 15%", () => {
  const baseline = buildBaselineCompetitionPlan(
    data.merchants,
    data.transactions,
    segmented.summaries,
    50000
  );
  const comparison = compareReplan({
    merchants: data.merchants,
    transactions: data.transactions,
    segmentSummaries: segmented.summaries,
    baseline,
    constraints: {
      totalBudgetPkr: 40000,
      merchantOverrides: {
        "m-salon": { maxAllowedDiscountPercent: 15 },
      },
    },
  });

  assert.equal(comparison.feasible, true);
  assert.equal(comparison.revised.allocatedBudgetPkr, 40000);
  assert.equal(comparison.budgetDeltaPkr, -10000);

  const salonAfter = comparison.revised.merchantAllocations.find((a) => a.merchantId === "m-salon");
  assert.ok(salonAfter);
  assert.ok(
    salonAfter.discountPercent <= 15,
    `Salon discount ${salonAfter.discountPercent}% must respect 15% cap`
  );
  for (const alloc of comparison.revised.merchantAllocations) {
    assert.equal(alloc.constraintsPassed, true);
  }
});

test("Merchant discount restrictions and minimum profit margin enforcement", () => {
  const salon = data.merchants.find((m) => m.id === "m-salon")!;
  const violatingDiscount = evaluateMerchantAllocation(
    salon,
    { merchantId: "m-salon", budgetPkr: 15000, discountPercent: 22 },
    data.transactions,
    { maxAllowedDiscountPercent: 15 }
  );
  assert.equal(violatingDiscount.constraintsPassed, false);
  assert.ok(violatingDiscount.constraintNotes.some((n) => n.includes("exceeds merchant cap")));

  const marginMax = computeMaxMarginSafeDiscountPercent(
    salon.cogsRatio,
    salon.overheadRatio,
    salon.minProfitMargin
  );
  assert.ok(marginMax > 20 && marginMax < 35);

  const violatingMargin = evaluateMerchantAllocation(
    salon,
    { merchantId: "m-salon", budgetPkr: 15000, discountPercent: 38 },
    data.transactions
  );
  assert.equal(violatingMargin.constraintsPassed, false);
  assert.ok(
    violatingMargin.constraintNotes.some((n) => n.includes("below minimum")),
    "Must flag minimum profit margin breach"
  );
});

test("Infeasible scenario explains why no solution exists", () => {
  const baseline = buildBaselineCompetitionPlan(
    data.merchants,
    data.transactions,
    segmented.summaries,
    50000
  );
  const infeasible = compareReplan({
    merchants: data.merchants,
    transactions: data.transactions,
    segmentSummaries: segmented.summaries,
    baseline,
    constraints: {
      totalBudgetPkr: 30000,
      merchantOverrides: {
        "m-rest": { minProfitMarginPercent: 60 }, // impossible above COGS+overhead of 60%
      },
    },
  });
  assert.equal(infeasible.feasible, false);
  assert.ok(infeasible.summary.includes("No feasible solution"));
});

test("Human approval workflow: Draft → Awaiting Approval → Approved / Rejected", () => {
  const wfFile = path.resolve(process.cwd(), "data/workflow_campaigns.json");
  const backup = fs.existsSync(wfFile) ? fs.readFileSync(wfFile, "utf-8") : null;

  try {
    const options = generateCampaignOptions({
      merchants: data.merchants,
      transactions: data.transactions,
      segmentSummaries: segmented.summaries,
      constraints: { totalBudgetPkr: 40000 },
    });

    const created = createWorkflowCampaign({
      name: "Test Approval Campaign",
      scenarioLabel: "Unit Test",
      option: options[0],
      submitForApproval: false,
    });
    assert.equal(created.status, "Draft");

    assert.throws(() =>
      transitionWorkflowCampaign({
        id: created.id,
        targetStatus: "Approved",
        actor: "Tester",
        note: "Should fail direct Draft -> Approved",
      })
    );

    const submitted = transitionWorkflowCampaign({
      id: created.id,
      targetStatus: "Awaiting Approval",
      actor: "Tester",
      note: "Ready for review",
    });
    assert.equal(submitted.status, "Awaiting Approval");

    const approved = transitionWorkflowCampaign({
      id: created.id,
      targetStatus: "Approved",
      actor: "Manager",
      note: "Approved simulated launch",
    });
    assert.equal(approved.status, "Approved");
    assert.equal(approved.history.length, 3);

    const rejectedBase = createWorkflowCampaign({
      name: "Test Reject Campaign",
      scenarioLabel: "Unit Test",
      option: options[1],
      submitForApproval: true,
    });
    const rejected = transitionWorkflowCampaign({
      id: rejectedBase.id,
      targetStatus: "Rejected",
      actor: "Manager",
      note: "Insufficient Salon incentive",
    });
    assert.equal(rejected.status, "Rejected");
  } finally {
    if (backup !== null) {
      fs.writeFileSync(wfFile, backup, "utf-8");
    } else if (fs.existsSync(wfFile)) {
      fs.unlinkSync(wfFile);
    }
  }
});
