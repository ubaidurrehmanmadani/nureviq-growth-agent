export function formatPkr(amount: number): string {
  const sign = amount < 0 ? "-" : "";
  return `${sign}PKR ${Math.abs(Math.round(amount)).toLocaleString("en-US")}`;
}

export function formatPct(val: number, showSign = false): string {
  const sign = showSign && val > 0 ? "+" : "";
  return `${sign}${val.toFixed(1)}%`;
}

export function formatShortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export function formatTimestamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export async function apiFetch<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { "Content-Type": "application/json", ...(options?.headers ?? {}) },
    ...options,
  });
  const text = await res.text();
  let body: Record<string, unknown> = {};
  if (text) {
    try {
      body = JSON.parse(text) as Record<string, unknown>;
    } catch {
      body = {};
    }
  }
  if (!res.ok) {
    if (typeof body.error === "string" && body.error.trim()) {
      throw new Error(body.error);
    }
    if (res.status === 502 || res.status === 504) {
      throw new Error(
        `Upstream gateway returned HTTP ${res.status}. The agent request timed out or the server restarted. Please retry.`
      );
    }
    throw new Error(`Request failed with status ${res.status}`);
  }
  return body as T;
}
