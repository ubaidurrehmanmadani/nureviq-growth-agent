import { useEffect, useState } from "react";
import { Loader2, Send, Wrench } from "lucide-react";
import type { AgentRunRecord, HealthResponse } from "../types/api.ts";
import { apiFetch, formatTimestamp } from "../utils/format.ts";

const SUGGESTED_PROMPTS = [
  {
    label: "Diagnose 20% weekend drop",
    mode: "diagnosis" as const,
    prompt:
      "Weekend sales fell about 20% last month. Why did this happen, reject any misleading correlations, note missing data limitations, and tell me which customers should I target first?",
  },
  {
    label: "Replan PKR 50k → PKR 40k",
    mode: "replanning" as const,
    prompt:
      "Our campaign budget was cut from PKR 50,000 to PKR 40,000 and the Salon refuses discounts above 15%. Replan our three-merchant campaign while protecting every merchant's minimum profit margin and show before-and-after numbers.",
  },
  {
    label: "Compare two campaign options",
    mode: "planning" as const,
    prompt:
      "Generate and compare two campaign alternatives under a PKR 45,000 budget targeting Loyal and At-Risk customers. Clearly separate historical facts from projections.",
  },
  {
    label: "Test insufficient evidence",
    mode: "diagnosis" as const,
    prompt:
      "Did a nearby competitor steal our weekend customers in November through lower pricing or stronger Instagram ads? Verify strictly against the data we have.",
  },
];

export function AgentView() {
  const [prompt, setPrompt] = useState(SUGGESTED_PROMPTS[0].prompt);
  const [mode, setMode] = useState<AgentRunRecord["mode"]>("diagnosis");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AgentRunRecord | null>(null);
  const [health, setHealth] = useState<HealthResponse | null>(null);

  useEffect(() => {
    apiFetch<HealthResponse>("/api/health").then(setHealth).catch(() => null);
    apiFetch<{ runs: AgentRunRecord[] }>("/api/agent/runs")
      .then((res) => {
        if (res.runs.length > 0) setResult(res.runs[0]);
      })
      .catch(() => null);
  }, []);

  async function handleRun(overridePrompt?: string, overrideMode?: AgentRunRecord["mode"]) {
    const activePrompt = (overridePrompt ?? prompt).trim();
    if (!activePrompt || loading) return;
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<AgentRunRecord>("/api/agent/run", {
        method: "POST",
        body: JSON.stringify({ prompt: activePrompt, mode: overrideMode ?? mode }),
      });
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2">
        <div>
          <h1 className="text-2xl font-semibold text-[#0B1F3A] tracking-tight">
            AI Growth Agent
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Multi-step Gemini agent executing server-side data, segmentation, diagnosis, and
            constraint-validation tools.
          </p>
        </div>
        {health && (
          <div className="text-xs text-slate-600 whitespace-nowrap">
            Provider:{" "}
            <span className="font-medium text-[#0B1F3A]">
              {health.aiProvider === "vertex-ai" ? "Vertex AI (ADC)" : "Gemini API"}
            </span>{" "}
            · {health.model} ·{" "}
            <span className={health.aiConfigured ? "text-emerald-700 font-medium" : "text-amber-700 font-medium"}>
              {health.aiConfigured ? "Configured" : "Key required"}
            </span>
          </div>
        )}
      </div>

      {/* Prompt Composer */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap gap-2">
          {SUGGESTED_PROMPTS.map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => {
                setPrompt(item.prompt);
                setMode(item.mode);
              }}
              className="px-3 py-1.5 text-xs font-medium text-[#0B1F3A] bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {item.label}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleRun();
          }}
          className="space-y-3"
        >
          <label htmlFor="agent-prompt" className="sr-only">
            Ask the NUREVIQ AI Growth Agent
          </label>
          <textarea
            id="agent-prompt"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            rows={3}
            placeholder="Ask about sales drops, customer segments, campaign alternatives, or budget replanning..."
            className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#1D4ED8] focus:border-[#1D4ED8]"
          />
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span>Task mode:</span>
              <select
                aria-label="Agent task mode"
                value={mode}
                onChange={(e) => setMode(e.target.value as AgentRunRecord["mode"])}
                className="border border-slate-300 rounded-md px-2 py-1 text-xs text-slate-800 bg-white"
              >
                <option value="diagnosis">Sales Diagnosis</option>
                <option value="planning">Campaign Planning</option>
                <option value="replanning">Dynamic Replanning</option>
                <option value="general">General Analysis</option>
              </select>
            </div>
            <button
              type="submit"
              disabled={loading || prompt.trim().length < 3}
              className="inline-flex items-center justify-center gap-2 px-5 py-2 bg-[#0B1F3A] text-white text-sm font-medium rounded-lg hover:bg-[#102A4C] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Running Agent Tools...
                </>
              ) : (
                <>
                  <Send className="w-4 h-4" />
                  Run Growth Agent
                </>
              )}
            </button>
          </div>
        </form>

        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            <div className="font-medium">Agent execution failed</div>
            <div className="mt-1">{error}</div>
          </div>
        )}
      </div>

      {/* Latest Run Output + Auditable Tool Timeline */}
      {result && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-5">
            <div className="bg-white border border-slate-200 rounded-lg p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <h2 className="text-base font-semibold text-[#0B1F3A]">Agent Synthesis</h2>
                <span className="text-xs text-slate-500 font-mono tabular-nums">
                  {result.traces.length} tool calls · {result.durationMs}ms ·{" "}
                  {formatTimestamp(result.timestamp)}
                </span>
              </div>
              <div className="mt-4 text-sm text-slate-800 leading-relaxed whitespace-pre-line">
                {result.answer}
              </div>
            </div>

            {/* Evidence Separation Grid */}
            <div className="bg-white border border-slate-200 rounded-lg p-5 grid grid-cols-1 md:grid-cols-2 gap-5">
              <div>
                <h3 className="text-xs font-semibold text-emerald-800 mb-2">
                  Historical Facts Retrieved
                </h3>
                <ul className="space-y-1.5 text-xs text-slate-700 list-disc pl-4">
                  {result.evidenceSummary.historicalFacts.length > 0 ? (
                    result.evidenceSummary.historicalFacts.map((f, i) => <li key={i}>{f}</li>)
                  ) : (
                    <li className="text-slate-500">No historical transaction tools invoked.</li>
                  )}
                </ul>
              </div>
              <div>
                <h3 className="text-xs font-semibold text-[#1D4ED8] mb-2">
                  Projections (Deterministic Estimates)
                </h3>
                <ul className="space-y-1.5 text-xs text-slate-700 list-disc pl-4">
                  {result.evidenceSummary.projections.length > 0 ? (
                    result.evidenceSummary.projections.map((p, i) => <li key={i}>{p}</li>)
                  ) : (
                    <li className="text-slate-500">No campaign projection tools invoked.</li>
                  )}
                </ul>
              </div>
              <div>
                <h3 className="text-xs font-semibold text-amber-800 mb-2">
                  Rejected Misleading Correlations
                </h3>
                <ul className="space-y-1.5 text-xs text-slate-700 list-disc pl-4">
                  {result.evidenceSummary.rejectedCorrelations.length > 0 ? (
                    result.evidenceSummary.rejectedCorrelations.map((r, i) => <li key={i}>{r}</li>)
                  ) : (
                    <li className="text-slate-500">Run diagnosis prompt to test confounders.</li>
                  )}
                </ul>
              </div>
              <div>
                <h3 className="text-xs font-semibold text-slate-800 mb-2">
                  Data Limitations & Insufficient Evidence
                </h3>
                <ul className="space-y-1.5 text-xs text-slate-700 list-disc pl-4">
                  {result.evidenceSummary.insufficientDataFlags.length > 0 ? (
                    result.evidenceSummary.insufficientDataFlags.map((d, i) => <li key={i}>{d}</li>)
                  ) : (
                    <li className="text-slate-500">
                      Only Oct–Dec 2026 synthetic POS & offer records are available.
                    </li>
                  )}
                </ul>
              </div>
            </div>
          </div>

          {/* Auditable Timeline */}
          <div className="bg-white border border-slate-200 rounded-lg p-5">
            <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
              <Wrench className="w-4 h-4 text-[#0F766E]" />
              <h2 className="text-base font-semibold text-[#0B1F3A]">Tool Execution Timeline</h2>
            </div>
            <div className="mt-4 space-y-4">
              {result.traces.length === 0 ? (
                <p className="text-xs text-slate-500">No backend tools were called in this run.</p>
              ) : (
                result.traces.map((t, idx) => (
                  <div key={t.id} className="pb-4 border-b border-slate-100 last:border-0 last:pb-0">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-mono font-semibold text-[#0B1F3A]">
                        {idx + 1}. {t.toolName}
                      </span>
                      <span className="font-mono text-slate-500 tabular-nums">{t.durationMs}ms</span>
                    </div>
                    <p className="text-xs text-slate-700 mt-1">{t.resultSummary}</p>
                    <p className="text-xs text-slate-500 mt-1 italic">{t.decisionJustification}</p>
                    <div className="mt-1.5 text-[11px] font-mono text-slate-500 bg-slate-50 rounded px-2 py-1 overflow-x-auto">
                      args: {JSON.stringify(t.arguments)}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
