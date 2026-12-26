import type {
  AgentRunRecord,
  CampaignOption,
  CustomerMetrics,
  HistoricalCampaign,
  Merchant,
  Offer,
  ReplanComparison,
  SegmentSummary,
  Transaction,
  WorkflowCampaign,
} from "../../shared/types.ts";

export interface HealthResponse {
  status: string;
  aiProvider: "gemini-api" | "vertex-ai";
  aiConfigured: boolean;
  model: string;
  vertexLocation?: string;
}

export interface MerchantPerfRow {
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

export interface MonthlyTrendRow {
  monthKey: string;
  label: string;
  revenuePkr: number;
  profitPkr: number;
  orders: number;
  weekendRevenuePkr: number;
  weekdayRevenuePkr: number;
  marginPercent: number;
}

export interface WeeklyTrendRow {
  weekStart: string;
  revenuePkr: number;
  profitPkr: number;
  orders: number;
  weekendRevenuePkr: number;
  weekdayRevenuePkr: number;
}

export interface WeekendDiagnosisData {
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

export interface OverviewResponse {
  referenceDate: string;
  kpis: {
    totalSalesPkr: number;
    totalGrossSalesPkr: number;
    totalDiscountsPkr: number;
    totalProfitPkr: number;
    totalOrders: number;
    avgOrderValuePkr: number;
    profitMarginPercent: number;
    totalCustomers: number;
    activeCustomers: number;
    weekendSalesPkr: number;
    weekdaySalesPkr: number;
    weekendOrderCount: number;
    weekdayOrderCount: number;
    octToNovSalesChangePercent: number;
    octToNovWeekendChangePercent: number;
    octToNovWeekdayChangePercent: number;
  };
  merchantPerformance: MerchantPerfRow[];
  monthlyTrends: MonthlyTrendRow[];
  weeklyTrends: WeeklyTrendRow[];
  customerGrowth: Array<{
    monthKey: string;
    newCustomers: number;
    cumulativeCustomers: number;
  }>;
  campaignPerformance: Array<
    HistoricalCampaign & {
      roiMultiple: number;
      actualProfitMarginPercent: number;
    }
  >;
  weekendDiagnosis: WeekendDiagnosisData;
}

export interface MerchantsResponse {
  merchants: Merchant[];
  performance: MerchantPerfRow[];
  offers: Offer[];
}

export interface SegmentsResponse {
  referenceDate: string;
  summaries: SegmentSummary[];
  customers: CustomerMetrics[];
}

export interface SalesAnalyticsResponse {
  monthlyTrends: MonthlyTrendRow[];
  weeklyTrends: WeeklyTrendRow[];
  customerGrowth: Array<{
    monthKey: string;
    newCustomers: number;
    cumulativeCustomers: number;
  }>;
  merchantPerformance: MerchantPerfRow[];
  diagnosis: WeekendDiagnosisData;
  weatherStats: Array<{
    condition: string;
    octWeekendDays: number;
    octAvgDailyRevPkr: number;
    novWeekendDays: number;
    novAvgDailyRevPkr: number;
  }>;
  recentTransactions: Transaction[];
}

export type {
  AgentRunRecord,
  CampaignOption,
  CustomerMetrics,
  ReplanComparison,
  SegmentSummary,
  WorkflowCampaign,
};
