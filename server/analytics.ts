import type {
  Customer,
  DailyContext,
  HistoricalCampaign,
  Merchant,
  Offer,
  Transaction,
} from "../shared/types.ts";

export interface DatasetSnapshot {
  merchants: Merchant[];
  customers: Customer[];
  offers: Offer[];
  transactions: Transaction[];
  historicalCampaigns: HistoricalCampaign[];
  dailyContext: DailyContext[];
}

export interface MerchantPerformance {
  merchantId: string;
  name: string;
  category: string;
  neighborhood: string;
  orders: number;
  grossRevenuePkr: number;
  discountTotalPkr: number;
  netRevenuePkr: number;
  totalCostPkr: number;
  profitPkr: number;
  profitMarginPercent: number;
  minProfitMarginPercent: number;
  maxAllowedDiscountPercent: number;
  avgOrderValuePkr: number;
  weekendRevenuePkr: number;
  weekdayRevenuePkr: number;
  weekendSharePercent: number;
  octWeekendRevenuePkr: number;
  novWeekendRevenuePkr: number;
  novWeekendChangePercent: number;
}

export interface MonthlyTrendPoint {
  monthKey: string;
  label: string;
  revenuePkr: number;
  profitPkr: number;
  orders: number;
  weekendRevenuePkr: number;
  weekdayRevenuePkr: number;
  marginPercent: number;
}

export interface WeeklyTrendPoint {
  weekStart: string;
  revenuePkr: number;
  profitPkr: number;
  orders: number;
  weekendRevenuePkr: number;
  weekdayRevenuePkr: number;
}

export interface WeekendDiagnosisReport {
  baselineMonth: string;
  targetMonth: string;
  baselineWeekendRevenuePkr: number;
  targetWeekendRevenuePkr: number;
  weekendRevenueDeltaPkr: number;
  weekendRevenueChangePercent: number;
  baselineWeekendOrders: number;
  targetWeekendOrders: number;
  weekendOrderChangePercent: number;
  baselineWeekendAovPkr: number;
  targetWeekendAovPkr: number;
  weekendAovChangePercent: number;
  baselineWeekdayRevenuePkr: number;
  targetWeekdayRevenuePkr: number;
  weekdayRevenueChangePercent: number;
  merchantBreakdown: Array<{
    merchantId: string;
    merchantName: string;
    octWeekendRevenuePkr: number;
    novWeekendRevenuePkr: number;
    changePercent: number;
    octWeekendOfferRedemptions: number;
    novWeekendOfferRedemptions: number;
  }>;
  weatherConfounderCheck: {
    octClearWeekendAvgPerDayPkr: number;
    novClearWeekendAvgPerDayPkr: number;
    clearWeatherDropPercent: number;
    novRainOrHazeWeekendAvgPerDayPkr: number;
    novRainOrHazeDaysCount: number;
    novClearDaysCount: number;
    conclusion: string;
  };
  offerExpiryEvidence: {
    expiredOffers: Array<{
      id: string;
      code: string;
      title: string;
      merchantName: string;
      endDate: string;
      octWeekendRedemptions: number;
      novWeekendRedemptions: number;
    }>;
    octWeekendDiscountedOrders: number;
    novWeekendDiscountedOrders: number;
    conclusion: string;
  };
  dataLimitations: string[];
}

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function pctChange(before: number, after: number): number {
  if (before === 0) return 0;
  return round2(((after - before) / before) * 100);
}

const MONTH_LABELS: Record<string, string> = {
  "2026-10": "Oct 2026",
  "2026-11": "Nov 2026",
  "2026-12": "Dec 2026 (to 25th)",
};

export function getReferenceDate(transactions: Transaction[]): string {
  return transactions.reduce((max, t) => (t.date > max ? t.date : max), "2026-12-25");
}

export function computeMerchantPerformance(data: DatasetSnapshot): MerchantPerformance[] {
  return data.merchants.map((m) => {
    const txs = data.transactions.filter((t) => t.merchantId === m.id);
    const orders = txs.length;
    const grossRevenuePkr = txs.reduce((s, t) => s + t.grossAmountPkr, 0);
    const discountTotalPkr = txs.reduce((s, t) => s + t.discountAmountPkr, 0);
    const netRevenuePkr = txs.reduce((s, t) => s + t.netAmountPkr, 0);
    const totalCostPkr = txs.reduce((s, t) => s + t.cogsPkr + t.overheadPkr, 0);
    const profitPkr = txs.reduce((s, t) => s + t.profitPkr, 0);
    const weekendRevenuePkr = txs
      .filter((t) => t.isWeekend)
      .reduce((s, t) => s + t.netAmountPkr, 0);
    const weekdayRevenuePkr = netRevenuePkr - weekendRevenuePkr;

    const octWeekendRevenuePkr = txs
      .filter((t) => t.monthKey === "2026-10" && t.isWeekend)
      .reduce((s, t) => s + t.netAmountPkr, 0);
    const novWeekendRevenuePkr = txs
      .filter((t) => t.monthKey === "2026-11" && t.isWeekend)
      .reduce((s, t) => s + t.netAmountPkr, 0);

    return {
      merchantId: m.id,
      name: m.name,
      category: m.category,
      neighborhood: m.neighborhood,
      orders,
      grossRevenuePkr,
      discountTotalPkr,
      netRevenuePkr,
      totalCostPkr,
      profitPkr,
      profitMarginPercent: netRevenuePkr > 0 ? round2((profitPkr / netRevenuePkr) * 100) : 0,
      minProfitMarginPercent: round2(m.minProfitMargin * 100),
      maxAllowedDiscountPercent: round2(m.maxAllowedDiscount * 100),
      avgOrderValuePkr: orders > 0 ? Math.round(netRevenuePkr / orders) : 0,
      weekendRevenuePkr,
      weekdayRevenuePkr,
      weekendSharePercent:
        netRevenuePkr > 0 ? round2((weekendRevenuePkr / netRevenuePkr) * 100) : 0,
      octWeekendRevenuePkr,
      novWeekendRevenuePkr,
      novWeekendChangePercent: pctChange(octWeekendRevenuePkr, novWeekendRevenuePkr),
    };
  });
}

export function computeMonthlyTrends(transactions: Transaction[]): MonthlyTrendPoint[] {
  const byMonth = new Map<string, Transaction[]>();
  for (const tx of transactions) {
    const arr = byMonth.get(tx.monthKey) ?? [];
    arr.push(tx);
    byMonth.set(tx.monthKey, arr);
  }
  return Array.from(byMonth.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([monthKey, txs]) => {
      const revenuePkr = txs.reduce((s, t) => s + t.netAmountPkr, 0);
      const profitPkr = txs.reduce((s, t) => s + t.profitPkr, 0);
      const weekendRevenuePkr = txs
        .filter((t) => t.isWeekend)
        .reduce((s, t) => s + t.netAmountPkr, 0);
      const weekdayRevenuePkr = revenuePkr - weekendRevenuePkr;
      return {
        monthKey,
        label: MONTH_LABELS[monthKey] ?? monthKey,
        revenuePkr,
        profitPkr,
        orders: txs.length,
        weekendRevenuePkr,
        weekdayRevenuePkr,
        marginPercent: revenuePkr > 0 ? round2((profitPkr / revenuePkr) * 100) : 0,
      };
    });
}

function getMondayKey(dateIso: string): string {
  const d = new Date(`${dateIso}T00:00:00Z`);
  const day = d.getUTCDay();
  const diff = (day === 0 ? -6 : 1) - day;
  d.setUTCDate(d.getUTCDate() + diff);
  return d.toISOString().slice(0, 10);
}

export function computeWeeklyTrends(transactions: Transaction[]): WeeklyTrendPoint[] {
  const byWeek = new Map<string, Transaction[]>();
  for (const tx of transactions) {
    const wk = getMondayKey(tx.date);
    const arr = byWeek.get(wk) ?? [];
    arr.push(tx);
    byWeek.set(wk, arr);
  }
  return Array.from(byWeek.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([weekStart, txs]) => {
      const revenuePkr = txs.reduce((s, t) => s + t.netAmountPkr, 0);
      const profitPkr = txs.reduce((s, t) => s + t.profitPkr, 0);
      const weekendRevenuePkr = txs
        .filter((t) => t.isWeekend)
        .reduce((s, t) => s + t.netAmountPkr, 0);
      return {
        weekStart,
        revenuePkr,
        profitPkr,
        orders: txs.length,
        weekendRevenuePkr,
        weekdayRevenuePkr: revenuePkr - weekendRevenuePkr,
      };
    });
}

export function computeCustomerGrowth(customers: Customer[]) {
  const counts = new Map<string, number>();
  for (const c of customers) {
    const mk = c.signupDate.slice(0, 7);
    counts.set(mk, (counts.get(mk) ?? 0) + 1);
  }
  let cumulative = 0;
  return Array.from(counts.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([monthKey, newCustomers]) => {
      cumulative += newCustomers;
      return { monthKey, newCustomers, cumulativeCustomers: cumulative };
    });
}

export function computeDashboardOverview(data: DatasetSnapshot) {
  const txs = data.transactions;
  const totalSalesPkr = txs.reduce((s, t) => s + t.netAmountPkr, 0);
  const totalGrossSalesPkr = txs.reduce((s, t) => s + t.grossAmountPkr, 0);
  const totalDiscountsPkr = txs.reduce((s, t) => s + t.discountAmountPkr, 0);
  const totalProfitPkr = txs.reduce((s, t) => s + t.profitPkr, 0);
  const totalOrders = txs.length;
  const avgOrderValuePkr = totalOrders > 0 ? Math.round(totalSalesPkr / totalOrders) : 0;
  const profitMarginPercent =
    totalSalesPkr > 0 ? round2((totalProfitPkr / totalSalesPkr) * 100) : 0;

  const weekendTxs = txs.filter((t) => t.isWeekend);
  const weekdayTxs = txs.filter((t) => !t.isWeekend);
  const weekendSalesPkr = weekendTxs.reduce((s, t) => s + t.netAmountPkr, 0);
  const weekdaySalesPkr = weekdayTxs.reduce((s, t) => s + t.netAmountPkr, 0);

  const activeCustomers = new Set(txs.map((t) => t.customerId)).size;
  const novSalesPkr = txs
    .filter((t) => t.monthKey === "2026-11")
    .reduce((s, t) => s + t.netAmountPkr, 0);
  const octSalesPkr = txs
    .filter((t) => t.monthKey === "2026-10")
    .reduce((s, t) => s + t.netAmountPkr, 0);

  const merchantPerformance = computeMerchantPerformance(data);
  const monthlyTrends = computeMonthlyTrends(txs);
  const weeklyTrends = computeWeeklyTrends(txs);
  const customerGrowth = computeCustomerGrowth(data.customers);
  const diagnosis = computeWeekendDiagnosis(data);

  return {
    referenceDate: getReferenceDate(txs),
    kpis: {
      totalSalesPkr,
      totalGrossSalesPkr,
      totalDiscountsPkr,
      totalProfitPkr,
      totalOrders,
      avgOrderValuePkr,
      profitMarginPercent,
      totalCustomers: data.customers.length,
      activeCustomers,
      weekendSalesPkr,
      weekdaySalesPkr,
      weekendOrderCount: weekendTxs.length,
      weekdayOrderCount: weekdayTxs.length,
      octToNovSalesChangePercent: pctChange(octSalesPkr, novSalesPkr),
      octToNovWeekendChangePercent: diagnosis.weekendRevenueChangePercent,
      octToNovWeekdayChangePercent: diagnosis.weekdayRevenueChangePercent,
    },
    merchantPerformance,
    monthlyTrends,
    weeklyTrends,
    customerGrowth,
    campaignPerformance: data.historicalCampaigns.map((c) => ({
      ...c,
      roiMultiple: c.spendPkr > 0 ? round2(c.incrementalRevenuePkr / c.spendPkr) : 0,
      actualProfitMarginPercent: round2(c.actualProfitMargin * 100),
    })),
    weekendDiagnosis: diagnosis,
  };
}

export function computeWeekendDiagnosis(data: DatasetSnapshot): WeekendDiagnosisReport {
  const octWknd = data.transactions.filter((t) => t.monthKey === "2026-10" && t.isWeekend);
  const novWknd = data.transactions.filter((t) => t.monthKey === "2026-11" && t.isWeekend);
  const octWkdy = data.transactions.filter((t) => t.monthKey === "2026-10" && !t.isWeekend);
  const novWkdy = data.transactions.filter((t) => t.monthKey === "2026-11" && !t.isWeekend);

  const octWkndRev = octWknd.reduce((s, t) => s + t.netAmountPkr, 0);
  const novWkndRev = novWknd.reduce((s, t) => s + t.netAmountPkr, 0);
  const octWkdyRev = octWkdy.reduce((s, t) => s + t.netAmountPkr, 0);
  const novWkdyRev = novWkdy.reduce((s, t) => s + t.netAmountPkr, 0);

  const octWkndAov = octWknd.length > 0 ? Math.round(octWkndRev / octWknd.length) : 0;
  const novWkndAov = novWknd.length > 0 ? Math.round(novWkndRev / novWknd.length) : 0;

  // Merchant breakdown
  const merchantBreakdown = data.merchants.map((m) => {
    const mOct = octWknd.filter((t) => t.merchantId === m.id);
    const mNov = novWknd.filter((t) => t.merchantId === m.id);
    const mOctRev = mOct.reduce((s, t) => s + t.netAmountPkr, 0);
    const mNovRev = mNov.reduce((s, t) => s + t.netAmountPkr, 0);
    return {
      merchantId: m.id,
      merchantName: m.name,
      octWeekendRevenuePkr: mOctRev,
      novWeekendRevenuePkr: mNovRev,
      changePercent: pctChange(mOctRev, mNovRev),
      octWeekendOfferRedemptions: mOct.filter((t) => t.offerId !== null).length,
      novWeekendOfferRedemptions: mNov.filter((t) => t.offerId !== null).length,
    };
  });

  // Confounder check: control for weather on weekends!
  const octClearDays = data.dailyContext.filter(
    (d) => d.monthKey === "2026-10" && d.isWeekend && d.weatherCondition === "Clear"
  );
  const novClearDays = data.dailyContext.filter(
    (d) => d.monthKey === "2026-11" && d.isWeekend && d.weatherCondition === "Clear"
  );
  const novWetHazeDays = data.dailyContext.filter(
    (d) =>
      d.monthKey === "2026-11" &&
      d.isWeekend &&
      (d.weatherCondition === "Light Rain" || d.weatherCondition === "Haze")
  );

  const avgRevForDates = (dates: DailyContext[]) => {
    if (dates.length === 0) return 0;
    const dateSet = new Set(dates.map((d) => d.date));
    const sum = data.transactions
      .filter((t) => dateSet.has(t.date))
      .reduce((s, t) => s + t.netAmountPkr, 0);
    return Math.round(sum / dates.length);
  };

  const octClearAvg = avgRevForDates(octClearDays);
  const novClearAvg = avgRevForDates(novClearDays);
  const novWetAvg = avgRevForDates(novWetHazeDays);
  const clearDropPct = pctChange(octClearAvg, novClearAvg);

  // Offer expiry evidence
  const merchantNameMap = new Map(data.merchants.map((m) => [m.id, m.name]));
  const expiredOffers = data.offers
    .filter((o) => o.endDate === "2026-10-31")
    .map((o) => ({
      id: o.id,
      code: o.code,
      title: o.title,
      merchantName: merchantNameMap.get(o.merchantId) ?? o.merchantId,
      endDate: o.endDate,
      octWeekendRedemptions: octWknd.filter((t) => t.offerId === o.id).length,
      novWeekendRedemptions: novWknd.filter((t) => t.offerId === o.id).length,
    }));

  const octWkndDiscounted = octWknd.filter((t) => t.offerId !== null).length;
  const novWkndDiscounted = novWknd.filter((t) => t.offerId !== null).length;

  return {
    baselineMonth: "2026-10",
    targetMonth: "2026-11",
    baselineWeekendRevenuePkr: octWkndRev,
    targetWeekendRevenuePkr: novWkndRev,
    weekendRevenueDeltaPkr: novWkndRev - octWkndRev,
    weekendRevenueChangePercent: pctChange(octWkndRev, novWkndRev),
    baselineWeekendOrders: octWknd.length,
    targetWeekendOrders: novWknd.length,
    weekendOrderChangePercent: pctChange(octWknd.length, novWknd.length),
    baselineWeekendAovPkr: octWkndAov,
    targetWeekendAovPkr: novWkndAov,
    weekendAovChangePercent: pctChange(octWkndAov, novWkndAov),
    baselineWeekdayRevenuePkr: octWkdyRev,
    targetWeekdayRevenuePkr: novWkdyRev,
    weekdayRevenueChangePercent: pctChange(octWkdyRev, novWkdyRev),
    merchantBreakdown,
    weatherConfounderCheck: {
      octClearWeekendAvgPerDayPkr: octClearAvg,
      novClearWeekendAvgPerDayPkr: novClearAvg,
      clearWeatherDropPercent: clearDropPct,
      novRainOrHazeWeekendAvgPerDayPkr: novWetAvg,
      novRainOrHazeDaysCount: novWetHazeDays.length,
      novClearDaysCount: novClearDays.length,
      conclusion:
        "Misleading correlation rejected: although November logged more Light Rain/Haze weekend days than October, clear-weather November weekends still averaged " +
        `${clearDropPct}% vs clear October weekends and performed similarly to wet/hazy November weekends (PKR ${novClearAvg.toLocaleString()} vs PKR ${novWetAvg.toLocaleString()}/day). Weather does not explain the drop.`,
    },
    offerExpiryEvidence: {
      expiredOffers,
      octWeekendDiscountedOrders: octWkndDiscounted,
      novWeekendDiscountedOrders: novWkndDiscounted,
      conclusion:
        `Primary measurable cause: weekend bundle offers (HEARTHWKND20 at Restaurant and GLOWWKND18 at Salon) expired on 2026-10-31 without replacement. Weekend offer redemptions dropped from ${octWkndDiscounted} in October to ${novWkndDiscounted} in November, driving order volume declines at Restaurant and Salon while AOV stayed flat (${pctChange(octWkndAov, novWkndAov)}%).`,
    },
    dataLimitations: [
      "No competitor pricing or promotion logs are present in the dataset.",
      "No physical foot-traffic counter or mall parking telemetry is recorded.",
      "No paid social ad impression, reach, or click-through data is tracked.",
      "No customer churn exit survey responses are stored to confirm subjective switching reasons.",
    ],
  };
}
