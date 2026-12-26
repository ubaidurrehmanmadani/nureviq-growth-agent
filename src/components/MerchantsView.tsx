import { useEffect, useState } from "react";
import type { MerchantsResponse } from "../types/api.ts";
import { apiFetch, formatPct, formatPkr } from "../utils/format.ts";

export function MerchantsView() {
  const [data, setData] = useState<MerchantsResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<MerchantsResponse>("/api/merchants")
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : String(err)));
  }, []);

  if (error) {
    return (
      <div className="bg-white border border-red-200 rounded-lg p-6 text-sm text-red-700">
        Failed to load merchants: {error}
      </div>
    );
  }

  if (!data) {
    return <div className="h-64 bg-white border border-slate-200 rounded-lg animate-pulse" />;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-[#0B1F3A] tracking-tight">
          Merchants & Margin Constraints
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Cost ratios, minimum profit margin floors, discount ceilings, and historical offers
          enforced by the campaign planner.
        </p>
      </div>

      {/* Merchant Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {data.merchants.map((m) => {
          const perf = data.performance.find((p) => p.merchantId === m.id);
          return (
            <div key={m.id} className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
              <div>
                <div className="text-xs text-slate-500">
                  {m.category} · {m.neighborhood}
                </div>
                <h2 className="text-lg font-semibold text-[#0B1F3A] mt-0.5">{m.name}</h2>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs pt-2 border-t border-slate-100">
                <div>
                  <div className="text-slate-500">Net Revenue</div>
                  <div className="font-mono font-semibold text-[#0B1F3A] tabular-nums mt-0.5">
                    {formatPkr(perf?.netRevenuePkr ?? 0)}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Actual Margin</div>
                  <div className="font-mono font-semibold text-emerald-700 tabular-nums mt-0.5">
                    {formatPct(perf?.profitMarginPercent ?? 0)}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">COGS / Overhead</div>
                  <div className="font-mono text-slate-800 tabular-nums mt-0.5">
                    {Math.round(m.cogsRatio * 100)}% / {Math.round(m.overheadRatio * 100)}%
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Min Margin Floor</div>
                  <div className="font-mono text-slate-800 tabular-nums mt-0.5">
                    {Math.round(m.minProfitMargin * 100)}%
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Default Discount Cap</div>
                  <div className="font-mono text-slate-800 tabular-nums mt-0.5">
                    {Math.round(m.maxAllowedDiscount * 100)}%
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Nov Weekend Δ</div>
                  <div
                    className={`font-mono font-semibold tabular-nums mt-0.5 ${
                      (perf?.novWeekendChangePercent ?? 0) < 0 ? "text-red-700" : "text-emerald-700"
                    }`}
                  >
                    {formatPct(perf?.novWeekendChangePercent ?? 0, true)}
                  </div>
                </div>
              </div>

              <div className="text-xs text-slate-500 pt-2 border-t border-slate-100 tabular-nums">
                {perf?.orders ?? 0} orders · AOV {formatPkr(perf?.avgOrderValuePkr ?? 0)} · Capacity{" "}
                {m.maxCapacityOrdersPerMonth}/mo
              </div>
            </div>
          );
        })}
      </div>

      {/* Linked Offers Table */}
      <div className="bg-white border border-slate-200 rounded-lg p-5">
        <h2 className="text-base font-semibold text-[#0B1F3A] mb-3">Linked Offers & Discounts</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 pr-3 font-medium">Code</th>
                <th className="py-2 px-3 font-medium">Title</th>
                <th className="py-2 px-3 font-medium">Merchant</th>
                <th className="py-2 px-3 font-medium text-right">Discount</th>
                <th className="py-2 px-3 font-medium">Days</th>
                <th className="py-2 px-3 font-medium text-right">Min Spend</th>
                <th className="py-2 px-3 font-medium">Window</th>
                <th className="py-2 pl-3 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.offers.map((o) => {
                const mName = data.merchants.find((m) => m.id === o.merchantId)?.category ?? o.merchantId;
                return (
                  <tr key={o.id} className="hover:bg-slate-50">
                    <td className="py-2.5 pr-3 font-mono font-medium text-[#0B1F3A]">{o.code}</td>
                    <td className="py-2.5 px-3 text-slate-800">{o.title}</td>
                    <td className="py-2.5 px-3 text-slate-600">{mName}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">{o.discountPercent}%</td>
                    <td className="py-2.5 px-3 text-slate-600 capitalize">{o.validDays}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      {formatPkr(o.minSpendPkr)}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-600 whitespace-nowrap">
                      {o.startDate} to {o.endDate}
                    </td>
                    <td
                      className={`py-2.5 pl-3 font-medium ${
                        o.status === "Expired" ? "text-amber-700" : "text-emerald-700"
                      }`}
                    >
                      {o.status}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
