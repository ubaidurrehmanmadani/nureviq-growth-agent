import { GoogleGenAI } from "@google/genai";

// Use gemini-3.5-flash-lite by default for low-latency multi-step tool calling.
// Benchmark on this environment: gemini-3.5-flash-lite responds in ~0.8–1.5s/turn
// vs ~18.6–23.5s/turn on gemini-helium (which risked reverse-proxy 502/504 timeouts).
// Override anytime via server-side GEMINI_MODEL env var.
export const DEFAULT_GEMINI_MODEL =
  process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";

export interface AiRuntimeConfig {
  provider: "gemini-api" | "vertex-ai";
  configured: boolean;
  model: string;
  location?: string;
  projectConfigured?: boolean;
  vertexEnvPresent?: boolean;
  previewModeNotice?: string;
}

function isTruthyFlag(val?: string): boolean {
  const raw = (val ?? "").trim().toLowerCase();
  return raw === "true" || raw === "1" || raw === "yes";
}

function shouldUseVertexAi(): boolean {
  const enterpriseFlag = isTruthyFlag(process.env.GOOGLE_GENAI_USE_ENTERPRISE);
  if (!enterpriseFlag) return false;

  // Keep AI Studio preview/dev operational on GEMINI_API_KEY even when
  // production Cloud Run Vertex AI vars are already pre-staged in Secrets.
  // Production Cloud Run (NODE_ENV=production) uses Vertex AI ADC automatically.
  const isProd = process.env.NODE_ENV === "production";
  const allowVertexInDev = isTruthyFlag(process.env.GOOGLE_GENAI_ALLOW_VERTEX_IN_DEV);
  const hasApiKey = Boolean(
    (process.env.GEMINI_API_KEY ?? "").trim() &&
      process.env.GEMINI_API_KEY !== "MY_GEMINI_API_KEY"
  );

  if (!isProd && !allowVertexInDev && hasApiKey) {
    return false;
  }
  return true;
}

export function getAiRuntimeConfig(): AiRuntimeConfig {
  const vertexEnvPresent =
    isTruthyFlag(process.env.GOOGLE_GENAI_USE_ENTERPRISE) &&
    Boolean((process.env.GOOGLE_CLOUD_PROJECT ?? "").trim());

  if (shouldUseVertexAi()) {
    const project = (process.env.GOOGLE_CLOUD_PROJECT ?? "").trim();
    return {
      provider: "vertex-ai",
      configured: Boolean(project),
      projectConfigured: Boolean(project),
      vertexEnvPresent,
      model: DEFAULT_GEMINI_MODEL,
      location: (process.env.GOOGLE_CLOUD_LOCATION ?? "").trim() || "global",
    };
  }

  const apiKey = (process.env.GEMINI_API_KEY ?? "").trim();
  return {
    provider: "gemini-api",
    configured: Boolean(apiKey && apiKey !== "MY_GEMINI_API_KEY"),
    vertexEnvPresent,
    model: DEFAULT_GEMINI_MODEL,
    previewModeNotice: vertexEnvPresent
      ? "Preview runs on Gemini API; Vertex AI ADC is staged for production (NODE_ENV=production)."
      : undefined,
  };
}

let cachedClient: { key: string; client: GoogleGenAI } | null = null;

export function getGenAiClient(): {
  ai: GoogleGenAI;
  provider: "gemini-api" | "vertex-ai";
  model: string;
} {
  const headers = { "User-Agent": "aistudio-build" };

  if (shouldUseVertexAi()) {
    const project = (process.env.GOOGLE_CLOUD_PROJECT ?? "").trim();
    const location = (process.env.GOOGLE_CLOUD_LOCATION ?? "").trim() || "global";
    if (!project) {
      throw new Error(
        "Vertex AI enterprise mode is enabled (GOOGLE_GENAI_USE_ENTERPRISE=1), but GOOGLE_CLOUD_PROJECT is not configured."
      );
    }
    const cacheKey = `vertex:${project}:${location}`;
    if (!cachedClient || cachedClient.key !== cacheKey) {
      cachedClient = {
        key: cacheKey,
        client: new GoogleGenAI({
          vertexai: true,
          project,
          location,
          httpOptions: { headers },
        }),
      };
    }
    return { ai: cachedClient.client, provider: "vertex-ai", model: DEFAULT_GEMINI_MODEL };
  }

  const apiKey = (process.env.GEMINI_API_KEY ?? "").trim();
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    throw new Error(
      "GEMINI_API_KEY is not configured on the server. Set GEMINI_API_KEY in Settings > Secrets (or run in production with GOOGLE_GENAI_USE_ENTERPRISE=true and Vertex AI ADC)."
    );
  }
  const cacheKey = `api:${apiKey.slice(-6)}`;
  if (!cachedClient || cachedClient.key !== cacheKey) {
    cachedClient = {
      key: cacheKey,
      client: new GoogleGenAI({
        apiKey,
        httpOptions: { headers },
      }),
    };
  }
  return { ai: cachedClient.client, provider: "gemini-api", model: DEFAULT_GEMINI_MODEL };
}
