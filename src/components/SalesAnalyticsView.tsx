import { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { SalesAnalyticsResponse } from "../types/api.ts";
import { apiFetch, formatPct, formatPkr } from "../utils/format.ts";

export function SalesAnalyticsView() {
  const [data, setData] = useState<SalesAnalyticsResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<SalesAnalyticsResponse>("/api/sales-analytics")
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : String(err)));
  }, []);

  if (error) {
    return (
      <div className="bg-white border border-red-200 rounded-lg p-6 text-sm text-red-700">
        Failed to load sales analytics: {error}
      </div>
    );
  }

  if (!data) {
    return <div className="h-72 bg-white border border-slate-200 rounded-lg animate-pulse" />;
  }

  const { diagnosis, monthlyTrends, customerGrowth, weatherStats, recentTransactions } = data;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-[#0B1F3A] tracking-tight">
          Sales Analytics & Causal Evidence
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Historical revenue, customer growth, weekend vs weekday diagnosis, weather confounder
          rejection, and transaction audit ledger.
        </p>
      </div>

      {/* Top Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <h2 className="text-base font-semibold text-[#0B1F3A]">
            Monthly Weekend vs Weekday Revenue
          </h2>
          <p className="text-xs text-slate-500 mt-0.5 mb-4">
            Note December reflects partial month through Dec 25
          </p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyTrends} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#475569" }} />
                <YAxis
                  tick={{ fontSize: 11, fill: "#64748B" }}
                  tickFormatter={(v: number) => `${Math.round(v / 1000)}k`}
                />
                <Tooltip formatter={(val) => formatPkr(Number(val ?? 0))} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="weekdayRevenuePkr" name="Weekday" fill="#1D4ED8" radius={[4, 4, 0, 0]} />
                <Bar dataKey="weekendRevenuePkr" name="Weekend" fill="#0F766E" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <h2 className="text-base font-semibold text-[#0B1F3A]">Customer Growth Curve</h2>
          <p className="text-xs text-slate-500 mt-0.5 mb-4">
            Cumulative customer signups across synthetic cohort
          </p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={customerGrowth} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="monthKey" tick={{ fontSize: 11, fill: "#475569" }} />
                <YAxis tick={{ fontSize: 11, fill: "#64748B" }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Line
                  type="monotone"
                  dataKey="cumulativeCustomers"
                  name="Cumulative Customers"
                  stroke="#0B1F3A"
                  strokeWidth={2}
                  dot={{ r: 3 }}
                />
                <Line
                  type="monotone"
                  dataKey="newCustomers"
                  name="New Signups"
                  stroke="#0F766E"
                  strokeWidth={2}
                  dot={{ r: 3 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Diagnostic Proof Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div>
            <div className="text-xs font-medium text-teal-800">
              Underlying Cause · Verified from Transaction Offers
            </div>
            <h2 className="text-base font-semibold text-[#0B1F3A] mt-0.5">
              Offer Expiry Impact (Oct → Nov Weekends)
            </h2>
            <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
              {diagnosis.offerExpiryEvidence.conclusion}
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-2 font-medium">Merchant</th>
                  <th className="py-2 px-2 font-medium text-right">Oct Wknd</th>
                  <th className="py-2 px-2 font-medium text-right">Nov Wknd</th>
                  <th className="py-2 px-2 font-medium text-right">Change</th>
                  <th className="py-2 pl-2 font-medium text-right">Offers Oct→Nov</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {diagnosis.merchantBreakdown.map((m) => (
                  <tr key={m.merchantId}>
                    <td className="py-2 pr-2 font-medium text-slate-900">{m.merchantName}</td>
                    <td className="py-2 px-2 text-right font-mono tabular-nums">
                      {formatPkr(m.octWeekendRevenuePkr)}
                    </td>
                    <td className="py-2 px-2 text-right font-mono tabular-nums">
                      {formatPkr(m.novWeekendRevenuePkr)}
                    </td>
                    <td
                      className={`py-2 px-2 text-right font-mono tabular-nums font-medium ${
                        m.changePercent < -10 ? "text-red-700" : "text-slate-700"
                      }`}
                    >
                      {formatPct(m.changePercent, true)}
                    </td>
                    <td className="py-2 pl-2 text-right font-mono tabular-nums text-slate-600">
                      {m.octWeekendOfferRedemptions} → {m.novWeekendOfferRedemptions}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="pt-2 border-t border-slate-100">
            <h3 className="text-xs font-semibold text-slate-800 mb-1.5">
              Insufficient Evidence Flags
            </h3>
            <ul className="list-disc pl-4 space-y-1 text-xs text-slate-600">
              {diagnosis.dataLimitations.map((lim, i) => (
                <li key={i}>{lim}</li>
              ))}
            </ul>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div>
            <div className="text-xs font-medium text-amber-800">
              Misleading Correlation · Controlled & Rejected
            </div>
            <h2 className="text-base font-semibold text-[#0B1F3A] mt-0.5">
              Weather Confounder Check (Avg Revenue / Weekend Day)
            </h2>
            <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
              {diagnosis.weatherConfounderCheck.conclusion}
            </p>
          </div>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={weatherStats.filter((w) => w.octWeekendDays > 0 || w.novWeekendDays > 0)}
                margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="condition" tick={{ fontSize: 12, fill: "#475569" }} />
                <YAxis
                  tick={{ fontSize: 11, fill: "#64748B" }}
                  tickFormatter={(v: number) => `${Math.round(v / 1000)}k`}
                />
                <Tooltip formatter={(val) => formatPkr(Number(val ?? 0))} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar
                  dataKey="octAvgDailyRevPkr"
                  name="Oct Avg/Day"
                  fill="#0B1F3A"
                  radius={[4, 4, 0, 0]}
                />
                <Bar
                  dataKey="novAvgDailyRevPkr"
                  name="Nov Avg/Day"
                  fill="#D97706"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="text-xs text-slate-600 tabular-nums pt-2 border-t border-slate-100">
            Clear Oct weekends: {formatPkr(diagnosis.weatherConfounderCheck.octClearWeekendAvgPerDayPkr)}/day · Clear Nov weekends: {formatPkr(diagnosis.weatherConfounderCheck.novClearWeekendAvgPerDayPkr)}/day ({formatPct(diagnosis.weatherConfounderCheck.clearWeatherDropPercent, true)})
          </div>
        </div>
      </div>

      {/* Recent Transactions Ledger */}
      <div className="bg-white border border-slate-200 rounded-lg p-5">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-base font-semibold text-[#0B1F3A]">Recent Transaction Ledger</h2>
          <span className="text-xs text-slate-500">Latest 30 linked rows</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 pr-2 font-medium">ID</th>
                <th className="py-2 px-2 font-medium">Date</th>
                <th className="py-2 px-2 font-medium">Customer</th>
                <th className="py-2 px-2 font-medium">Merchant</th>
                <th className="py-2 px-2 font-medium">Day</th>
                <th className="py-2 px-2 font-medium text-right">Net Amount</th>
                <th className="py-2 px-2 font-medium text-right">Discount</th>
                <th className="py-2 pl-2 font-medium text-right">Profit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {recentTransactions.map((tx) => (
                <tr key={tx.id} className="hover:bg-slate-50">
                  <td className="py-2 pr-2 font-mono text-slate-600">{tx.id}</td>
                  <td className="py-2 px-2 font-mono text-slate-700 whitespace-nowrap">{tx.date}</td>
                  <td className="py-2 px-2 font-mono text-slate-600">{tx.customerId}</td>
                  <td className="py-2 px-2 font-mono text-slate-600">{tx.merchantId}</td>
                  <td className="py-2 px-2 text-slate-600">
                    {tx.isWeekend ? "Weekend" : "Weekday"}
                  </td>
                  <td className="py-2 px-2 text-right font-mono tabular-nums">
                    {formatPkr(tx.netAmountPkr)}
                  </td>
                  <td className="py-2 px-2 text-right font-mono tabular-nums text-slate-600">
                    {tx.discountPercent}%
                  </td>
                  <td className="py-2 pl-2 text-right font-mono tabular-nums text-emerald-700">
                    {formatPkr(tx.profitPkr)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
