import type {
  Customer,
  CustomerMetrics,
  CustomerSegmentName,
  Merchant,
  SegmentSummary,
  Transaction,
} from "../shared/types.ts";
import { getReferenceDate, round2 } from "./analytics.ts";

export const SEGMENT_RULES: Record<
  CustomerSegmentName,
  { rule: string; action: string }
> = {
  "At-Risk": {
    rule: "2+ historical orders AND last purchase ≥ 30 days before the reference date (2026-12-25).",
    action: "Win-back weekend offer targeting Restaurant & Salon with moderate margin-safe discount (12–15%).",
  },
  "High-Value": {
    rule: "Active within 29 days AND cumulative net spend ≥ PKR 24,000 (top spend tier).",
    action: "VIP early-access bundles or value-add perks instead of steep discounts to preserve margins.",
  },
  Loyal: {
    rule: "Active within 29 days AND 5+ total orders (repeat cadence across Oct–Dec).",
    action: "Repeat-visit weekend bundle credits and cross-merchant referrals (Restaurant + Salon).",
  },
  "Price-Sensitive": {
    rule: "2+ total orders AND discount redemption rate ≥ 60% of orders.",
    action: "Minimum-spend gated offers (e.g., PKR 2,400+) so discounts grow basket size rather than eroding margin.",
  },
  Developing: {
    rule: "Customers who do not yet meet At-Risk, High-Value, Loyal, or Price-Sensitive thresholds.",
    action: "Second-purchase nudge and onboarding offer at preferred merchant.",
  },
};

function daysBetween(earlierIso: string, laterIso: string): number {
  const a = new Date(`${earlierIso}T00:00:00Z`).getTime();
  const b = new Date(`${laterIso}T00:00:00Z`).getTime();
  return Math.max(0, Math.round((b - a) / (1000 * 60 * 60 * 24)));
}

export function segmentCustomers(
  customers: Customer[],
  transactions: Transaction[],
  merchants: Merchant[],
  explicitReferenceDate?: string
): {
  referenceDate: string;
  customers: CustomerMetrics[];
  summaries: SegmentSummary[];
} {
  const referenceDate = explicitReferenceDate ?? getReferenceDate(transactions);
  const merchantNameMap = new Map(merchants.map((m) => [m.id, m.name]));

  const txByCustomer = new Map<string, Transaction[]>();
  for (const tx of transactions) {
    const list = txByCustomer.get(tx.customerId) ?? [];
    list.push(tx);
    txByCustomer.set(tx.customerId, list);
  }

  const metrics: CustomerMetrics[] = customers.map((c) => {
    const cTxs = txByCustomer.get(c.id) ?? [];
    const totalOrders = cTxs.length;
    const totalSpendPkr = cTxs.reduce((s, t) => s + t.netAmountPkr, 0);
    const avgOrderValuePkr = totalOrders > 0 ? Math.round(totalSpendPkr / totalOrders) : 0;
    const lastOrderDate =
      cTxs.length > 0
        ? cTxs.reduce((max, t) => (t.date > max ? t.date : max), cTxs[0].date)
        : c.signupDate;
    const recencyDays = cTxs.length > 0 ? daysBetween(lastOrderDate, referenceDate) : 999;
    const discountedOrders = cTxs.filter((t) => t.discountPercent > 0).length;
    const discountRate = totalOrders > 0 ? round2((discountedOrders / totalOrders) * 100) : 0;
    const weekendOrders = cTxs.filter((t) => t.isWeekend).length;
    const weekdayOrders = totalOrders - weekendOrders;
    const uniqueMerchants = new Set(cTxs.map((t) => t.merchantId)).size;

    const secondaryFlags: string[] = [];
    if (totalOrders >= 2 && discountRate >= 60) secondaryFlags.push("High Discount Usage");
    if (totalSpendPkr >= 24000) secondaryFlags.push("Top Spend Tier");
    if (recencyDays >= 30 && totalOrders >= 2) secondaryFlags.push("Inactive ≥ 30 Days");
    if (totalOrders >= 5) secondaryFlags.push("5+ Orders");
    if (weekendOrders >= 2) secondaryFlags.push("Weekend Buyer");

    // Deterministic priority classification so every customer belongs to exactly one primary segment
    let segment: CustomerSegmentName;
    let selectionReason: string;

    if (totalOrders >= 2 && recencyDays >= 30) {
      segment = "At-Risk";
      selectionReason = `${totalOrders} historical orders, last order ${lastOrderDate} (${recencyDays} days inactive ≥ 30-day threshold).`;
    } else if (totalSpendPkr >= 24000 && recencyDays < 30) {
      segment = "High-Value";
      selectionReason = `PKR ${totalSpendPkr.toLocaleString()} cumulative spend (≥ PKR 24,000) across ${totalOrders} orders, active ${recencyDays}d ago.`;
    } else if (totalOrders >= 2 && discountRate >= 60) {
      segment = "Price-Sensitive";
      selectionReason = `${discountedOrders}/${totalOrders} orders (${discountRate}%) used a discount offer (≥ 60% threshold).`;
    } else if (totalOrders >= 5 && recencyDays < 30) {
      segment = "Loyal";
      selectionReason = `${totalOrders} repeat orders (≥ 5 threshold) with recent purchase ${recencyDays} days ago.`;
    } else {
      segment = "Developing";
      selectionReason = `${totalOrders} orders, PKR ${totalSpendPkr.toLocaleString()} spend, ${recencyDays}d recency, ${discountRate}% discount rate.`;
    }

    return {
      customerId: c.id,
      name: c.name,
      neighborhood: c.neighborhood,
      preferredMerchantId: c.preferredMerchantId,
      preferredMerchantName: merchantNameMap.get(c.preferredMerchantId) ?? c.preferredMerchantId,
      channel: c.channel,
      totalOrders,
      totalSpendPkr,
      avgOrderValuePkr,
      lastOrderDate,
      recencyDays,
      discountedOrders,
      discountRate,
      weekendOrders,
      weekdayOrders,
      uniqueMerchants,
      segment,
      secondaryFlags,
      selectionReason,
    };
  });

  const order: CustomerSegmentName[] = [
    "Loyal",
    "High-Value",
    "At-Risk",
    "Price-Sensitive",
    "Developing",
  ];

  const summaries: SegmentSummary[] = order.map((segName) => {
    const group = metrics.filter((m) => m.segment === segName);
    const count = group.length;
    const totalSpendPkr = group.reduce((s, m) => s + m.totalSpendPkr, 0);
    const totalOrders = group.reduce((s, m) => s + m.totalOrders, 0);
    const weekendOrders = group.reduce((s, m) => s + m.weekendOrders, 0);
    return {
      segment: segName,
      customerCount: count,
      sharePercent: customers.length > 0 ? round2((count / customers.length) * 100) : 0,
      totalSpendPkr,
      avgSpendPkr: count > 0 ? Math.round(totalSpendPkr / count) : 0,
      avgOrders: count > 0 ? round2(totalOrders / count) : 0,
      avgRecencyDays:
        count > 0
          ? round2(
              group
                .filter((g) => g.recencyDays < 999)
                .reduce((s, g) => s + g.recencyDays, 0) /
                Math.max(1, group.filter((g) => g.recencyDays < 999).length)
            )
          : 0,
      avgDiscountRate:
        count > 0 ? round2(group.reduce((s, g) => s + g.discountRate, 0) / count) : 0,
      weekendOrderShare:
        totalOrders > 0 ? round2((weekendOrders / totalOrders) * 100) : 0,
      selectionRule: SEGMENT_RULES[segName].rule,
      recommendedAction: SEGMENT_RULES[segName].action,
    };
  });

  return { referenceDate, customers: metrics, summaries };
}
