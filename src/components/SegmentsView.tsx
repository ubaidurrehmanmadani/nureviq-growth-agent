import { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { SegmentsResponse } from "../types/api.ts";
import { apiFetch, formatPct, formatPkr } from "../utils/format.ts";

const SEGMENTS = ["All", "Loyal", "High-Value", "At-Risk", "Price-Sensitive", "Developing"];

export function SegmentsView() {
  const [data, setData] = useState<SegmentsResponse | null>(null);
  const [selected, setSelected] = useState("All");
  const [search, setSearch] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<SegmentsResponse>("/api/segments")
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : String(err)));
  }, []);

  if (error) {
    return (
      <div className="bg-white border border-red-200 rounded-lg p-6 text-sm text-red-700">
        Failed to load segments: {error}
      </div>
    );
  }

  if (!data) {
    return <div className="h-72 bg-white border border-slate-200 rounded-lg animate-pulse" />;
  }

  const filtered = data.customers.filter((c) => {
    const matchesSeg = selected === "All" || c.segment === selected;
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      c.name.toLowerCase().includes(q) ||
      c.customerId.toLowerCase().includes(q) ||
      c.neighborhood.toLowerCase().includes(q);
    return matchesSeg && matchesSearch;
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-[#0B1F3A] tracking-tight">
          Customer Segments
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Deterministic behavioral segmentation computed from purchase recency, frequency, spend,
          and discount redemption · Reference date {data.referenceDate}
        </p>
      </div>

      {/* Segment Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {data.summaries.map((s) => (
          <div key={s.segment} className="bg-white border border-slate-200 rounded-lg p-5">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-base font-semibold text-[#0B1F3A]">{s.segment}</h2>
              <span className="font-mono text-sm font-semibold text-[#0F766E] tabular-nums">
                {s.customerCount} ({formatPct(s.sharePercent)})
              </span>
            </div>
            <div className="mt-2 text-xs text-slate-600 tabular-nums">
              Avg Spend {formatPkr(s.avgSpendPkr)} · Avg {s.avgOrders} orders ·{" "}
              {s.avgRecencyDays}d recency · {formatPct(s.avgDiscountRate)} discounted
            </div>
            <p className="mt-3 text-xs text-slate-700 leading-relaxed">
              <span className="font-medium text-slate-900">Rule:</span> {s.selectionRule}
            </p>
            <p className="mt-1.5 text-xs text-slate-500 leading-relaxed">
              <span className="font-medium text-slate-700">Action:</span> {s.recommendedAction}
            </p>
          </div>
        ))}
      </div>

      {/* Segment Distribution Chart */}
      <div className="bg-white border border-slate-200 rounded-lg p-5">
        <h2 className="text-base font-semibold text-[#0B1F3A] mb-3">
          Segment Total Spend & Customer Count
        </h2>
        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data.summaries} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="segment" tick={{ fontSize: 12, fill: "#475569" }} />
              <YAxis
                tick={{ fontSize: 11, fill: "#64748B" }}
                tickFormatter={(v: number) => `${Math.round(v / 1000)}k`}
              />
              <Tooltip formatter={(val) => formatPkr(Number(val ?? 0))} />
              <Bar dataKey="totalSpendPkr" name="Cumulative Spend" fill="#0B1F3A" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Filterable Customer Table */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {SEGMENTS.map((seg) => (
              <button
                key={seg}
                onClick={() => setSelected(seg)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  selected === seg
                    ? "bg-white text-[#0B1F3A] shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {seg}
              </button>
            ))}
          </div>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, ID, or area..."
            className="w-full md:w-64 border border-slate-300 rounded-lg px-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
          />
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 pr-3 font-medium">Customer</th>
                <th className="py-2 px-2 font-medium">Segment</th>
                <th className="py-2 px-2 font-medium text-right">Orders</th>
                <th className="py-2 px-2 font-medium text-right">Spend</th>
                <th className="py-2 px-2 font-medium text-right">Recency</th>
                <th className="py-2 px-2 font-medium text-right">Disc. Rate</th>
                <th className="py-2 pl-3 font-medium">Selection Evidence</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.slice(0, 40).map((c) => (
                <tr key={c.customerId} className="hover:bg-slate-50">
                  <td className="py-2.5 pr-3">
                    <div className="font-medium text-slate-900">{c.name}</div>
                    <div className="text-slate-500 font-mono">
                      {c.customerId} · {c.neighborhood}
                    </div>
                  </td>
                  <td className="py-2.5 px-2 font-medium text-[#0B1F3A] whitespace-nowrap">
                    {c.segment}
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums">{c.totalOrders}</td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums whitespace-nowrap">
                    {formatPkr(c.totalSpendPkr)}
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                    {c.recencyDays === 999 ? "—" : `${c.recencyDays}d`}
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                    {formatPct(c.discountRate)}
                  </td>
                  <td className="py-2.5 pl-3 text-slate-600 max-w-md">{c.selectionReason}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {filtered.length > 40 && (
            <div className="mt-3 text-xs text-slate-500">
              Showing 40 of {filtered.length} matching customers. Use search or segment filters to narrow down.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
