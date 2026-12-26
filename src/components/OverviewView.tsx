import { useEffect, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ArrowRight } from "lucide-react";
import type { OverviewResponse } from "../types/api.ts";
import { apiFetch, formatPct, formatPkr } from "../utils/format.ts";

interface OverviewViewProps {
  onNavigate: (tab: string) => void;
}

export function OverviewView({ onNavigate }: OverviewViewProps) {
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<OverviewResponse>("/api/overview")
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : String(err)));
  }, []);

  if (error) {
    return (
      <div className="bg-white border border-red-200 rounded-lg p-6 text-sm text-red-700">
        Unable to load overview metrics: {error}
      </div>
    );
  }

  if (!data) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 bg-white border border-slate-200 rounded-lg" />
          ))}
        </div>
        <div className="h-72 bg-white border border-slate-200 rounded-lg" />
      </div>
    );
  }

  const { kpis, weeklyTrends, merchantPerformance, campaignPerformance, weekendDiagnosis } = data;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-[#0B1F3A] tracking-tight">
            Executive Overview
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Historical facts calculated from {kpis.totalOrders} transactions across{" "}
            {merchantPerformance.length} merchants and {kpis.totalCustomers} customers · As of{" "}
            {data.referenceDate}
          </p>
        </div>
        <button
          onClick={() => onNavigate("agent")}
          className="inline-flex items-center gap-2 px-4 py-2 bg-[#0B1F3A] text-white text-sm font-medium rounded-lg hover:bg-[#102A4C] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          Investigate Weekend Drop
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>

      {/* Primary KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="text-xs font-medium text-slate-500">Total Net Sales</div>
          <div className="mt-2 text-2xl font-semibold text-[#0B1F3A] font-mono tabular-nums">
            {formatPkr(kpis.totalSalesPkr)}
          </div>
          <div className="mt-2 text-xs text-slate-600 tabular-nums">
            {kpis.totalOrders} orders · Oct→Nov{" "}
            <span className={kpis.octToNovSalesChangePercent < 0 ? "text-amber-700 font-medium" : "text-emerald-700 font-medium"}>
              {formatPct(kpis.octToNovSalesChangePercent, true)}
            </span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="text-xs font-medium text-slate-500">Net Profit Margin</div>
          <div className="mt-2 text-2xl font-semibold text-[#0B1F3A] font-mono tabular-nums">
            {formatPct(kpis.profitMarginPercent)}
          </div>
          <div className="mt-2 text-xs text-slate-600 tabular-nums">
            {formatPkr(kpis.totalProfitPkr)} profit · {formatPkr(kpis.totalDiscountsPkr)} discounts
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="text-xs font-medium text-slate-500">Average Order Value</div>
          <div className="mt-2 text-2xl font-semibold text-[#0B1F3A] font-mono tabular-nums">
            {formatPkr(kpis.avgOrderValuePkr)}
          </div>
          <div className="mt-2 text-xs text-slate-600 tabular-nums">
            {kpis.activeCustomers}/{kpis.totalCustomers} customers active
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="text-xs font-medium text-slate-500">Weekend Sales (Oct→Nov)</div>
          <div className="mt-2 text-2xl font-semibold text-red-700 font-mono tabular-nums">
            {formatPct(kpis.octToNovWeekendChangePercent, true)}
          </div>
          <div className="mt-2 text-xs text-slate-600 tabular-nums">
            Weekdays {formatPct(kpis.octToNovWeekdayChangePercent, true)} · Root cause found
          </div>
        </div>
      </div>

      {/* Charts Split */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
            <div>
              <h2 className="text-base font-semibold text-[#0B1F3A]">
                Weekly Revenue: Weekend vs Weekday
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Historical net sales in PKR (Oct 1 – Dec 25, 2026)
              </p>
            </div>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={weeklyTrends} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis
                  dataKey="weekStart"
                  tick={{ fontSize: 11, fill: "#64748B" }}
                  tickFormatter={(v: string) => v.slice(5)}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: "#64748B" }}
                  tickFormatter={(v: number) => `${Math.round(v / 1000)}k`}
                />
                <Tooltip
                  formatter={(value) => formatPkr(Number(value ?? 0))}
                  labelFormatter={(label) => `Week of ${label}`}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Area
                  type="monotone"
                  dataKey="weekdayRevenuePkr"
                  name="Weekday Revenue"
                  stackId="1"
                  stroke="#1D4ED8"
                  fill="#DBEAFE"
                  strokeWidth={2}
                />
                <Area
                  type="monotone"
                  dataKey="weekendRevenuePkr"
                  name="Weekend Revenue"
                  stackId="1"
                  stroke="#0F766E"
                  fill="#CCFBF1"
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <h2 className="text-base font-semibold text-[#0B1F3A]">Merchant Comparison</h2>
          <p className="text-xs text-slate-500 mt-0.5 mb-4">
            Net revenue and profit margin across partners
          </p>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={merchantPerformance}
                margin={{ top: 4, right: 8, left: 0, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="category" tick={{ fontSize: 11, fill: "#64748B" }} />
                <YAxis
                  tick={{ fontSize: 11, fill: "#64748B" }}
                  tickFormatter={(v: number) => `${Math.round(v / 1000)}k`}
                />
                <Tooltip formatter={(val) => formatPkr(Number(val ?? 0))} />
                <Bar dataKey="netRevenuePkr" name="Net Revenue" fill="#0B1F3A" radius={[4, 4, 0, 0]} />
                <Bar dataKey="profitPkr" name="Profit" fill="#0F766E" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 space-y-2 text-xs">
            {merchantPerformance.map((m) => (
              <div key={m.merchantId} className="flex items-center justify-between gap-2">
                <span className="text-slate-700 font-medium truncate">{m.category}</span>
                <span className="text-slate-600 font-mono tabular-nums whitespace-nowrap">
                  {formatPct(m.profitMarginPercent)} margin · min {m.minProfitMarginPercent}%
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Diagnostic Signal Strip + Historical Campaigns */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between">
          <div>
            <div className="text-xs font-medium text-teal-800">
              Active Growth Signal · Evidence Verified
            </div>
            <h2 className="text-base font-semibold text-[#0B1F3A] mt-1">
              Why November Weekend Sales Dropped {formatPct(Math.abs(weekendDiagnosis.weekendRevenueChangePercent))}
            </h2>
            <p className="text-sm text-slate-600 mt-2 leading-relaxed">
              {weekendDiagnosis.offerExpiryEvidence.conclusion}
            </p>
            <p className="text-xs text-slate-500 mt-3 leading-relaxed">
              {weekendDiagnosis.weatherConfounderCheck.conclusion}
            </p>
          </div>
          <div className="mt-4 pt-4 border-t border-slate-100 flex flex-wrap gap-3">
            <button
              onClick={() => onNavigate("analytics")}
              className="text-sm font-medium text-[#1D4ED8] hover:underline whitespace-nowrap cursor-pointer"
            >
              Inspect Confounder Proof
            </button>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <button
              onClick={() => onNavigate("scenarios")}
              className="text-sm font-medium text-[#0F766E] hover:underline whitespace-nowrap cursor-pointer"
            >
              Run PKR 50k → 40k Replan Demo
            </button>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base font-semibold text-[#0B1F3A]">
              Historical Campaign Facts
            </h2>
            <span className="text-xs text-slate-500">Completed Oct–Dec 2026</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3 font-medium">Campaign</th>
                  <th className="py-2 px-2 font-medium text-right">Spend</th>
                  <th className="py-2 px-2 font-medium text-right">Inc. Rev</th>
                  <th className="py-2 pl-2 font-medium text-right">Margin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {campaignPerformance.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50">
                    <td className="py-2.5 pr-3">
                      <div className="font-medium text-slate-900">{c.name}</div>
                      <div className="text-slate-500 mt-0.5">
                        {c.targetSegment} · {c.discountPercent}% · {c.redemptions} redemptions
                      </div>
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums whitespace-nowrap text-slate-700">
                      {formatPkr(c.spendPkr)}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums whitespace-nowrap text-emerald-700 font-medium">
                      {formatPkr(c.incrementalRevenuePkr)}
                    </td>
                    <td className="py-2.5 pl-2 text-right font-mono tabular-nums whitespace-nowrap text-slate-700">
                      {formatPct(c.actualProfitMarginPercent)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
