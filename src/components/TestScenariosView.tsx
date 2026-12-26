import { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Check, Loader2 } from "lucide-react";
import type { ReplanComparison } from "../types/api.ts";
import { apiFetch, formatPct, formatPkr } from "../utils/format.ts";

interface TestScenariosViewProps {
  onSentToApproval: () => void;
}

export function TestScenariosView({ onSentToApproval }: TestScenariosViewProps) {
  const [budget, setBudget] = useState(40000);
  const [salonCap, setSalonCap] = useState(15);
  const [restMinMargin, setRestMinMargin] = useState(20);
  const [comparison, setComparison] = useState<ReplanComparison | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  async function runScenario(
    nextBudget = budget,
    nextSalonCap = salonCap,
    nextRestMinMargin = restMinMargin
  ) {
    setLoading(true);
    setError(null);
    setSavedMsg(null);
    try {
      const res = await apiFetch<ReplanComparison>("/api/scenarios/replan", {
        method: "POST",
        body: JSON.stringify({
          totalBudgetPkr: nextBudget,
          merchantOverrides: {
            "m-salon": { maxAllowedDiscountPercent: nextSalonCap },
            "m-rest": { minProfitMarginPercent: nextRestMinMargin },
          },
          scenarioName: `Budget PKR ${nextBudget.toLocaleString()} · Salon ≤ ${nextSalonCap}%`,
        }),
      });
      setComparison(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    runScenario(40000, 15, 20);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function sendToApproval() {
    if (!comparison || !comparison.feasible) return;
    setSaving(true);
    setError(null);
    try {
      await apiFetch("/api/campaigns/workflow", {
        method: "POST",
        body: JSON.stringify({
          name: `Replanned PKR ${budget.toLocaleString()} Campaign (Salon ≤ ${salonCap}%)`,
          scenarioLabel: `Dynamic Replan from PKR 50,000 → PKR ${budget.toLocaleString()}`,
          submitForApproval: true,
          totalBudgetPkr: budget,
          strategyIndex: 0,
          merchantOverrides: {
            "m-salon": { maxAllowedDiscountPercent: salonCap },
            "m-rest": { minProfitMarginPercent: restMinMargin },
          },
        }),
      });
      setSavedMsg("Revised campaign sent to Approval Center.");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-[#0B1F3A] tracking-tight">
          Dynamic Replanning Scenarios
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Interactive BuildSprint 2026 demonstration: adapt the initial PKR 50,000 three-merchant
          campaign when budgets shrink and merchant discount or margin rules tighten.
        </p>
      </div>

      {/* Scenario Presets + Custom Sliders */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              setBudget(40000);
              setSalonCap(15);
              setRestMinMargin(20);
              runScenario(40000, 15, 20);
            }}
            className="px-3 py-1.5 text-xs font-medium bg-[#0B1F3A] text-white rounded-md hover:bg-[#102A4C] cursor-pointer whitespace-nowrap"
          >
            Competition Scenario: PKR 40k · Salon ≤ 15%
          </button>
          <button
            type="button"
            onClick={() => {
              setBudget(35000);
              setSalonCap(12);
              setRestMinMargin(20);
              runScenario(35000, 12, 20);
            }}
            className="px-3 py-1.5 text-xs font-medium bg-slate-100 text-slate-800 rounded-md hover:bg-slate-200 cursor-pointer whitespace-nowrap"
          >
            Severe Budget Cut: PKR 35k · Salon ≤ 12%
          </button>
          <button
            type="button"
            onClick={() => {
              setBudget(40000);
              setSalonCap(15);
              setRestMinMargin(60);
              runScenario(40000, 15, 60);
            }}
            className="px-3 py-1.5 text-xs font-medium bg-amber-50 text-amber-900 border border-amber-200 rounded-md hover:bg-amber-100 cursor-pointer whitespace-nowrap"
          >
            Infeasible Stress Test: Rest Min Margin 60%
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-slate-100">
          <label className="text-xs block">
            <span className="font-medium text-slate-700">Revised Budget (PKR)</span>
            <input
              type="number"
              value={budget}
              min={0}
              step={1000}
              onChange={(e) => setBudget(Number(e.target.value))}
              className="mt-1.5 w-full border border-slate-300 rounded-lg px-3 py-2 text-sm font-mono tabular-nums"
            />
          </label>
          <label className="text-xs block">
            <span className="font-medium text-slate-700">Salon Max Discount Cap (%)</span>
            <input
              type="number"
              value={salonCap}
              min={0}
              max={40}
              onChange={(e) => setSalonCap(Number(e.target.value))}
              className="mt-1.5 w-full border border-slate-300 rounded-lg px-3 py-2 text-sm font-mono tabular-nums"
            />
          </label>
          <label className="text-xs block">
            <span className="font-medium text-slate-700">Restaurant Min Margin (%)</span>
            <input
              type="number"
              value={restMinMargin}
              min={5}
              max={80}
              onChange={(e) => setRestMinMargin(Number(e.target.value))}
              className="mt-1.5 w-full border border-slate-300 rounded-lg px-3 py-2 text-sm font-mono tabular-nums"
            />
          </label>
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            disabled={loading}
            onClick={() => runScenario()}
            className="inline-flex items-center gap-2 px-4 py-2 bg-[#1D4ED8] text-white text-sm font-medium rounded-lg hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            Run Deterministic Replan
          </button>
        </div>

        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-800">
            {error}
          </div>
        )}
        {savedMsg && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-800 flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5">
              <Check className="w-4 h-4" />
              {savedMsg}
            </span>
            <button onClick={onSentToApproval} className="font-semibold underline cursor-pointer">
              Review in Approval Center
            </button>
          </div>
        )}
      </div>

      {comparison && (
        <div className="space-y-6">
          {/* Summary Banner */}
          <div
            className={`rounded-lg border p-5 ${
              comparison.feasible
                ? "bg-white border-emerald-200"
                : "bg-red-50 border-red-200"
            }`}
          >
            <div
              className={`text-xs font-semibold ${
                comparison.feasible ? "text-emerald-800" : "text-red-800"
              }`}
            >
              {comparison.feasible
                ? "Feasible Revised Strategy Computed"
                : "No Feasible Solution Under Current Constraints"}
            </div>
            <p className="text-sm text-slate-800 mt-1.5 leading-relaxed">{comparison.summary}</p>
            {comparison.feasible && (
              <div className="mt-4 pt-3 border-t border-slate-100 flex justify-end">
                <button
                  type="button"
                  disabled={saving}
                  onClick={sendToApproval}
                  className="inline-flex items-center gap-2 px-4 py-2 bg-[#0B1F3A] text-white text-xs font-medium rounded-lg hover:bg-[#102A4C] disabled:opacity-50 cursor-pointer"
                >
                  {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Send Revised Plan to Approval Center
                </button>
              </div>
            )}
          </div>

          {/* Before vs After KPI Delta */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-lg p-4">
              <div className="text-xs text-slate-500">Budget Allocation</div>
              <div className="mt-1 font-mono text-lg font-semibold text-[#0B1F3A] tabular-nums">
                {formatPkr(comparison.revised.allocatedBudgetPkr)}
              </div>
              <div className="text-xs text-slate-600 font-mono tabular-nums mt-0.5">
                was {formatPkr(comparison.baseline.allocatedBudgetPkr)} (
                {comparison.budgetDeltaPkr >= 0 ? "+" : ""}
                {formatPkr(comparison.budgetDeltaPkr)})
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-lg p-4">
              <div className="text-xs text-slate-500">Projected Revenue*</div>
              <div className="mt-1 font-mono text-lg font-semibold text-[#0B1F3A] tabular-nums">
                {formatPkr(comparison.revised.estimatedRevenuePkr)}
              </div>
              <div className="text-xs text-slate-600 font-mono tabular-nums mt-0.5">
                was {formatPkr(comparison.baseline.estimatedRevenuePkr)}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-lg p-4">
              <div className="text-xs text-slate-500">Customer Savings*</div>
              <div className="mt-1 font-mono text-lg font-semibold text-[#0F766E] tabular-nums">
                {formatPkr(comparison.revised.expectedCustomerSavingsPkr)}
              </div>
              <div className="text-xs text-slate-600 font-mono tabular-nums mt-0.5">
                was {formatPkr(comparison.baseline.expectedCustomerSavingsPkr)}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-lg p-4">
              <div className="text-xs text-slate-500">Projected Margin*</div>
              <div
                className={`mt-1 font-mono text-lg font-semibold tabular-nums ${
                  comparison.feasible ? "text-emerald-700" : "text-red-700"
                }`}
              >
                {formatPct(comparison.revised.projectedProfitMarginPercent)}
              </div>
              <div className="text-xs text-slate-600 font-mono tabular-nums mt-0.5">
                was {formatPct(comparison.baseline.projectedProfitMarginPercent)} (
                {comparison.marginDeltaPts >= 0 ? "+" : ""}
                {comparison.marginDeltaPts} pts)
              </div>
            </div>
          </div>

          {/* Chart + Table */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white border border-slate-200 rounded-lg p-5">
              <h2 className="text-base font-semibold text-[#0B1F3A] mb-3">
                Before vs After Budget Allocation
              </h2>
              <div className="h-60 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={comparison.merchantDeltas} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="merchantName" tick={{ fontSize: 10, fill: "#475569" }} />
                    <YAxis
                      tick={{ fontSize: 11, fill: "#64748B" }}
                      tickFormatter={(v: number) => `${Math.round(v / 1000)}k`}
                    />
                    <Tooltip formatter={(val) => formatPkr(Number(val ?? 0))} />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar dataKey="budgetBefore" name="Before (PKR 50k)" fill="#94A3B8" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="budgetAfter" name="After (Revised)" fill="#0B1F3A" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg p-5">
              <h2 className="text-base font-semibold text-[#0B1F3A] mb-3">
                Merchant Constraint Comparison
              </h2>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2 pr-2 font-medium">Merchant</th>
                      <th className="py-2 px-2 font-medium text-right">Budget Δ</th>
                      <th className="py-2 px-2 font-medium text-right">Discount</th>
                      <th className="py-2 px-2 font-medium text-right">Margin*</th>
                      <th className="py-2 pl-2 font-medium text-right">Check</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {comparison.merchantDeltas.map((d) => (
                      <tr key={d.merchantId}>
                        <td className="py-2.5 pr-2 font-medium text-slate-900">{d.merchantName}</td>
                        <td className="py-2.5 px-2 text-right font-mono tabular-nums whitespace-nowrap">
                          {formatPkr(d.budgetBefore)} → {formatPkr(d.budgetAfter)}
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono tabular-nums whitespace-nowrap">
                          {d.discountBefore}% → {d.discountAfter}%
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono tabular-nums whitespace-nowrap">
                          {formatPct(d.marginBefore)} → {formatPct(d.marginAfter)}
                        </td>
                        <td
                          className={`py-2.5 pl-2 text-right font-semibold ${
                            d.constraintStatus === "Passed" ? "text-emerald-700" : "text-red-700"
                          }`}
                        >
                          {d.constraintStatus}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mt-3 text-[11px] text-slate-500">
                *Deterministic server-side projections using Oct–Dec 2026 merchant AOV and cost ratios.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
