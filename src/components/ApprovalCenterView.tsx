import { useEffect, useState } from "react";
import type { CampaignStatus, WorkflowCampaign } from "../../shared/types.ts";
import { apiFetch, formatPct, formatPkr, formatTimestamp } from "../utils/format.ts";

const STATUS_STYLE: Record<CampaignStatus, string> = {
  Draft: "text-slate-700",
  "Awaiting Approval": "text-[#1D4ED8]",
  Approved: "text-emerald-700",
  Rejected: "text-red-700",
  "Revision Required": "text-amber-700",
};

const FILTERS: Array<CampaignStatus | "All"> = [
  "All",
  "Draft",
  "Awaiting Approval",
  "Approved",
  "Revision Required",
  "Rejected",
];

export function ApprovalCenterView() {
  const [campaigns, setCampaigns] = useState<WorkflowCampaign[]>([]);
  const [filter, setFilter] = useState<CampaignStatus | "All">("All");
  const [noteById, setNoteById] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    try {
      const res = await apiFetch<{ campaigns: WorkflowCampaign[] }>("/api/campaigns/workflow");
      setCampaigns(res.campaigns);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function transition(id: string, targetStatus: CampaignStatus) {
    setBusyId(id);
    setError(null);
    try {
      const note =
        noteById[id]?.trim() ||
        (targetStatus === "Approved"
          ? "Approved for simulated launch (no messages sent to real customers)."
          : `Status updated to ${targetStatus}.`);
      await apiFetch(`/api/campaigns/workflow/${id}/transition`, {
        method: "POST",
        body: JSON.stringify({
          targetStatus,
          actor: "Merchant Reviewer",
          note,
        }),
      });
      setNoteById((prev) => ({ ...prev, [id]: "" }));
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusyId(null);
    }
  }

  const visible =
    filter === "All" ? campaigns : campaigns.filter((c) => c.status === filter);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-[#0B1F3A] tracking-tight">
          Approval Center
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Human-in-the-loop governance required before simulated campaign activation. No messages
          are ever sent to real customers.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg w-fit">
        {FILTERS.map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              filter === f
                ? "bg-white text-[#0B1F3A] shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            {f}
          </button>
        ))}
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
          {error}
        </div>
      )}

      {visible.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-lg p-8 text-center text-sm text-slate-500">
          No campaigns in the "{filter}" state yet.
        </div>
      ) : (
        <div className="space-y-4">
          {visible.map((c) => (
            <div key={c.id} className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
                <div>
                  <div className="text-xs text-slate-500">
                    {c.id} · {c.scenarioLabel} · Updated {formatTimestamp(c.updatedAt)}
                  </div>
                  <h2 className="text-base font-semibold text-[#0B1F3A] mt-0.5">{c.name}</h2>
                </div>
                <div className={`text-sm font-semibold whitespace-nowrap ${STATUS_STYLE[c.status]}`}>
                  {c.status}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-slate-100 text-xs">
                <div>
                  <div className="text-slate-500">Budget</div>
                  <div className="font-mono font-semibold tabular-nums text-[#0B1F3A] mt-0.5">
                    {formatPkr(c.option.allocatedBudgetPkr)}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Est. Revenue*</div>
                  <div className="font-mono font-semibold tabular-nums text-[#0B1F3A] mt-0.5">
                    {formatPkr(c.option.estimatedRevenuePkr)}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Proj. Margin*</div>
                  <div className="font-mono font-semibold tabular-nums text-emerald-700 mt-0.5">
                    {formatPct(c.option.projectedProfitMarginPercent)}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Constraint Check</div>
                  <div className="font-medium mt-0.5 text-slate-800">
                    {c.option.feasible ? "Passed" : "Violated"}
                  </div>
                </div>
              </div>

              {/* Action Controls */}
              <div className="pt-3 border-t border-slate-100 flex flex-col lg:flex-row lg:items-center gap-3">
                <input
                  type="text"
                  value={noteById[c.id] ?? ""}
                  onChange={(e) => setNoteById((prev) => ({ ...prev, [c.id]: e.target.value }))}
                  placeholder="Optional reviewer note for audit trail..."
                  className="flex-1 border border-slate-300 rounded-lg px-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
                />
                <div className="flex flex-wrap gap-2">
                  {c.status === "Draft" && (
                    <button
                      disabled={busyId === c.id}
                      onClick={() => transition(c.id, "Awaiting Approval")}
                      className="px-3.5 py-1.5 text-xs font-medium bg-[#1D4ED8] text-white rounded-md hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap cursor-pointer"
                    >
                      Submit for Approval
                    </button>
                  )}
                  {c.status === "Awaiting Approval" && (
                    <>
                      <button
                        disabled={busyId === c.id || !c.option.feasible}
                        onClick={() => transition(c.id, "Approved")}
                        className="px-3.5 py-1.5 text-xs font-medium bg-emerald-700 text-white rounded-md hover:bg-emerald-800 disabled:opacity-50 whitespace-nowrap cursor-pointer"
                      >
                        Approve (Simulated)
                      </button>
                      <button
                        disabled={busyId === c.id}
                        onClick={() => transition(c.id, "Revision Required")}
                        className="px-3.5 py-1.5 text-xs font-medium bg-amber-600 text-white rounded-md hover:bg-amber-700 disabled:opacity-50 whitespace-nowrap cursor-pointer"
                      >
                        Request Revision
                      </button>
                      <button
                        disabled={busyId === c.id}
                        onClick={() => transition(c.id, "Rejected")}
                        className="px-3.5 py-1.5 text-xs font-medium bg-red-700 text-white rounded-md hover:bg-red-800 disabled:opacity-50 whitespace-nowrap cursor-pointer"
                      >
                        Reject
                      </button>
                    </>
                  )}
                  {c.status === "Revision Required" && (
                    <button
                      disabled={busyId === c.id}
                      onClick={() => transition(c.id, "Awaiting Approval")}
                      className="px-3.5 py-1.5 text-xs font-medium bg-[#1D4ED8] text-white rounded-md hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap cursor-pointer"
                    >
                      Resubmit for Approval
                    </button>
                  )}
                  {c.status === "Rejected" && (
                    <button
                      disabled={busyId === c.id}
                      onClick={() => transition(c.id, "Revision Required")}
                      className="px-3.5 py-1.5 text-xs font-medium bg-slate-700 text-white rounded-md hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap cursor-pointer"
                    >
                      Reopen for Revision
                    </button>
                  )}
                </div>
              </div>

              {/* Audit History */}
              <div className="pt-3 border-t border-slate-100 space-y-1.5">
                <div className="text-[11px] font-semibold text-slate-600">Audit Trail</div>
                {c.history.map((h, i) => (
                  <div key={i} className="text-xs text-slate-600 flex flex-wrap gap-x-2">
                    <span className="font-mono text-slate-500">{formatTimestamp(h.timestamp)}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-medium text-slate-800">{h.action}</span>
                    <span>by {h.actor}</span>
                    <span className="text-slate-500">— {h.note}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
