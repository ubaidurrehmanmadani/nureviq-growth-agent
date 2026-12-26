import { useEffect, useState } from "react";
import { Check, Loader2 } from "lucide-react";
import type { CampaignOption, CustomerSegmentName } from "../../shared/types.ts";
import { apiFetch, formatPct, formatPkr } from "../utils/format.ts";

interface CampaignPlannerViewProps {
  onSubmitted: () => void;
}

const ALL_SEGMENTS: CustomerSegmentName[] = [
  "Loyal",
  "At-Risk",
  "High-Value",
  "Price-Sensitive",
];

export function CampaignPlannerView({ onSubmitted }: CampaignPlannerViewProps) {
  const [budget, setBudget] = useState(50000);
  const [salonCap, setSalonCap] = useState(25);
  const [restCap, setRestCap] = useState(25);
  const [clothCap, setClothCap] = useState(30);
  const [selectedSegments, setSelectedSegments] = useState<CustomerSegmentName[]>([
    "Loyal",
    "At-Risk",
  ]);
  const [options, setOptions] = useState<CampaignOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [submittingIdx, setSubmittingIdx] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  async function generatePlan() {
    setLoading(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await apiFetch<{ options: CampaignOption[] }>("/api/campaigns/plan", {
        method: "POST",
        body: JSON.stringify({
          totalBudgetPkr: budget,
          targetSegments: selectedSegments.length > 0 ? selectedSegments : ["Loyal", "At-Risk"],
          merchantOverrides: {
            "m-salon": { maxAllowedDiscountPercent: salonCap },
            "m-rest": { maxAllowedDiscountPercent: restCap },
            "m-cloth": { maxAllowedDiscountPercent: clothCap },
          },
        }),
      });
      setOptions(res.options);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    generatePlan();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function submitToApproval(opt: CampaignOption, idx: number) {
    setSubmittingIdx(idx);
    setError(null);
    setSuccessMsg(null);
    try {
      await apiFetch("/api/campaigns/workflow", {
        method: "POST",
        body: JSON.stringify({
          name: `${opt.strategyType} — PKR ${budget.toLocaleString()} Plan`,
          scenarioLabel: `Budget PKR ${budget.toLocaleString()} · Salon ≤ ${salonCap}%`,
          submitForApproval: true,
          totalBudgetPkr: budget,
          targetSegments: selectedSegments,
          strategyIndex: idx,
          merchantOverrides: {
            "m-salon": { maxAllowedDiscountPercent: salonCap },
            "m-rest": { maxAllowedDiscountPercent: restCap },
            "m-cloth": { maxAllowedDiscountPercent: clothCap },
          },
        }),
      });
      setSuccessMsg(`"${opt.label}" submitted to the Approval Center.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmittingIdx(null);
    }
  }

  function toggleSeg(seg: CustomerSegmentName) {
    setSelectedSegments((prev) =>
      prev.includes(seg) ? prev.filter((s) => s !== seg) : [...prev, seg]
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-[#0B1F3A] tracking-tight">
          Campaign Planner
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Deterministic server-side calculator comparing two campaign alternatives. Projections are
          separated from historical facts and require human approval before simulated launch.
        </p>
      </div>

      {/* Controls */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <label className="block text-xs">
            <span className="font-medium text-slate-700">Total Budget (PKR)</span>
            <input
              type="number"
              min={5000}
              max={500000}
              step={1000}
              value={budget}
              onChange={(e) => setBudget(Number(e.target.value))}
              className="mt-1.5 w-full border border-slate-300 rounded-lg px-3 py-2 text-sm font-mono tabular-nums"
            />
          </label>
          <label className="block text-xs">
            <span className="font-medium text-slate-700">Restaurant Max Discount (%)</span>
            <input
              type="number"
              min={5}
              max={45}
              value={restCap}
              onChange={(e) => setRestCap(Number(e.target.value))}
              className="mt-1.5 w-full border border-slate-300 rounded-lg px-3 py-2 text-sm font-mono tabular-nums"
            />
          </label>
          <label className="block text-xs">
            <span className="font-medium text-slate-700">Salon Max Discount (%)</span>
            <input
              type="number"
              min={5}
              max={45}
              value={salonCap}
              onChange={(e) => setSalonCap(Number(e.target.value))}
              className="mt-1.5 w-full border border-slate-300 rounded-lg px-3 py-2 text-sm font-mono tabular-nums"
            />
          </label>
          <label className="block text-xs">
            <span className="font-medium text-slate-700">Clothing Max Discount (%)</span>
            <input
              type="number"
              min={5}
              max={45}
              value={clothCap}
              onChange={(e) => setClothCap(Number(e.target.value))}
              className="mt-1.5 w-full border border-slate-300 rounded-lg px-3 py-2 text-sm font-mono tabular-nums"
            />
          </label>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-2 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-slate-600">Target Segments:</span>
            {ALL_SEGMENTS.map((seg) => {
              const active = selectedSegments.includes(seg);
              return (
                <button
                  key={seg}
                  type="button"
                  onClick={() => toggleSeg(seg)}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? "bg-[#0B1F3A] text-white"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                  }`}
                >
                  {seg}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={generatePlan}
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 bg-[#1D4ED8] text-white text-sm font-medium rounded-lg hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            Recalculate Options
          </button>
        </div>

        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-800">
            {error}
          </div>
        )}
        {successMsg && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-800 flex items-center justify-between gap-3">
            <span className="inline-flex items-center gap-1.5">
              <Check className="w-4 h-4" />
              {successMsg}
            </span>
            <button
              type="button"
              onClick={onSubmitted}
              className="font-semibold underline whitespace-nowrap cursor-pointer"
            >
              Open Approval Center
            </button>
          </div>
        )}
      </div>

      {/* Side-by-Side Comparison */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {options.map((opt, idx) => (
          <div key={opt.id} className="bg-white border border-slate-200 rounded-lg p-6 flex flex-col justify-between space-y-5">
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-xs text-slate-500">
                    {opt.strategyType} · {opt.targetAudience.join(", ")} ({opt.targetAudienceSize} customers)
                  </div>
                  <h2 className="text-lg font-semibold text-[#0B1F3A] mt-0.5">{opt.label}</h2>
                </div>
                <span
                  className={`text-xs font-semibold whitespace-nowrap ${
                    opt.feasible ? "text-emerald-700" : "text-red-700"
                  }`}
                >
                  {opt.feasible ? "Constraints Passed" : "Infeasible"}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-slate-100 text-xs">
                <div>
                  <div className="text-slate-500">Budget</div>
                  <div className="font-mono font-semibold text-[#0B1F3A] tabular-nums mt-0.5">
                    {formatPkr(opt.allocatedBudgetPkr)}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Est. Revenue*</div>
                  <div className="font-mono font-semibold text-[#0B1F3A] tabular-nums mt-0.5">
                    {formatPkr(opt.estimatedRevenuePkr)}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Cust. Savings*</div>
                  <div className="font-mono font-semibold text-[#0F766E] tabular-nums mt-0.5">
                    {formatPkr(opt.expectedCustomerSavingsPkr)}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Proj. Margin*</div>
                  <div className="font-mono font-semibold text-emerald-700 tabular-nums mt-0.5">
                    {formatPct(opt.projectedProfitMarginPercent)}
                  </div>
                </div>
              </div>

              {/* Merchant Allocation Table */}
              <div className="overflow-x-auto pt-2">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-1.5 pr-2 font-medium">Merchant</th>
                      <th className="py-1.5 px-2 font-medium text-right">Budget</th>
                      <th className="py-1.5 px-2 font-medium text-right">Disc.</th>
                      <th className="py-1.5 px-2 font-medium text-right">Orders*</th>
                      <th className="py-1.5 pl-2 font-medium text-right">Margin*</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {opt.merchantAllocations.map((a) => (
                      <tr key={a.merchantId}>
                        <td className="py-2 pr-2 font-medium text-slate-900">{a.category}</td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums">
                          {formatPkr(a.budgetPkr)}
                        </td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums">
                          {a.discountPercent}%
                        </td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums">
                          {a.expectedRedemptions}
                        </td>
                        <td
                          className={`py-2 pl-2 text-right font-mono tabular-nums ${
                            a.constraintsPassed ? "text-emerald-700" : "text-red-700 font-semibold"
                          }`}
                        >
                          {formatPct(a.projectedProfitMarginPercent)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="space-y-2.5 text-xs pt-2 border-t border-slate-100">
                <p className="text-slate-700">
                  <span className="font-semibold text-slate-900">Justification:</span>{" "}
                  {opt.justification}
                </p>
                <p className="text-slate-600">
                  <span className="font-semibold text-slate-800">Historical Basis:</span>{" "}
                  {opt.historicalBasisNote}
                </p>
                <div>
                  <span className="font-semibold text-slate-800">Assumptions:</span>
                  <ul className="list-disc pl-4 mt-1 space-y-0.5 text-slate-600">
                    {opt.assumptions.map((a, i) => (
                      <li key={i}>{a}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <span className="font-semibold text-slate-800">Risks:</span>
                  <ul className="list-disc pl-4 mt-1 space-y-0.5 text-slate-600">
                    {opt.risks.map((r, i) => (
                      <li key={i}>{r}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
              <span className="text-[11px] text-slate-500">
                *Deterministic projection, not historical fact
              </span>
              <button
                type="button"
                disabled={!opt.feasible || submittingIdx !== null}
                onClick={() => submitToApproval(opt, idx)}
                className="inline-flex items-center gap-2 px-4 py-2 bg-[#0B1F3A] text-white text-xs font-medium rounded-lg hover:bg-[#102A4C] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {submittingIdx === idx && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Submit for Approval
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
