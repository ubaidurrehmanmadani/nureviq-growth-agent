import { useEffect, useState } from "react";
import type { AgentRunRecord } from "../types/api.ts";
import { apiFetch, formatTimestamp } from "../utils/format.ts";

interface AgentActivityViewProps {
  onOpenAgent: () => void;
}

export function AgentActivityView({ onOpenAgent }: AgentActivityViewProps) {
  const [runs, setRuns] = useState<AgentRunRecord[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<{ runs: AgentRunRecord[] }>("/api/agent/runs")
      .then((res) => setRuns(res.runs))
      .catch((err) => setError(err instanceof Error ? err.message : String(err)));
  }, []);

  if (error) {
    return (
      <div className="bg-white border border-red-200 rounded-lg p-6 text-sm text-red-700">
        Failed to load agent activity: {error}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2">
        <div>
          <h1 className="text-2xl font-semibold text-[#0B1F3A] tracking-tight">
            Agent Activity Log
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Auditable record of Gemini agent executions, tools called, data retrieved, and decision
            justifications.
          </p>
        </div>
        <button
          onClick={onOpenAgent}
          className="px-4 py-2 bg-[#0B1F3A] text-white text-sm font-medium rounded-lg hover:bg-[#102A4C] whitespace-nowrap shrink-0 cursor-pointer"
        >
          Run New Agent Task
        </button>
      </div>

      {runs.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-lg p-10 text-center space-y-3">
          <p className="text-sm text-slate-600">
            No live AI agent runs recorded yet. Execute a diagnosis, planning, or replanning query
            to capture a full tool-call audit trace here.
          </p>
          <button
            onClick={onOpenAgent}
            className="px-4 py-2 bg-[#1D4ED8] text-white text-xs font-medium rounded-lg hover:bg-blue-700 cursor-pointer"
          >
            Open AI Growth Agent
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {runs.map((run) => (
            <div key={run.id} className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
                <div className="text-xs text-slate-500 font-mono">
                  {run.id} · {run.provider === "vertex-ai" ? "Vertex AI" : "Gemini API"} ·{" "}
                  {run.model} · {run.durationMs}ms
                </div>
                <div className="text-xs text-slate-500">{formatTimestamp(run.timestamp)}</div>
              </div>
              <div className="text-sm font-medium text-[#0B1F3A]">{run.prompt}</div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-1.5 pr-3 font-medium">Tool</th>
                      <th className="py-1.5 px-2 font-medium">Summary</th>
                      <th className="py-1.5 px-2 font-medium">Justification</th>
                      <th className="py-1.5 pl-2 font-medium text-right">Time</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {run.traces.map((t) => (
                      <tr key={t.id}>
                        <td className="py-2 pr-3 font-mono font-medium text-[#0F766E] whitespace-nowrap">
                          {t.toolName}
                        </td>
                        <td className="py-2 px-2 text-slate-700">{t.resultSummary}</td>
                        <td className="py-2 px-2 text-slate-500">{t.decisionJustification}</td>
                        <td className="py-2 pl-2 text-right font-mono tabular-nums text-slate-500">
                          {t.durationMs}ms
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
