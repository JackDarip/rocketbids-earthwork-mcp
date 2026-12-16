// Per-calculator usage counts.
// Every tool call writes one JSON line to the log ({"evt":"tool_call",...}), which Railway keeps,
// and adds to in-memory totals that GET /usage returns when USAGE_TOKEN is set.
// Nothing about the person is recorded: no IP, no raw user agent, no tool inputs or results.

import { timingSafeEqual } from "node:crypto";

type UsageRow = { calls: number; errors: number; total_ms: number; by_client: Record<string, number>; last_call_at: string };

const usageStartedAt = new Date().toISOString();
const usageByTool = new Map<string, UsageRow>();

// Groups a request's User-Agent into a broad family so usage can be split by assistant.
export function usageClientFamily(userAgent: string | undefined): string {
  const ua = (userAgent || "").toLowerCase();
  if (!ua) return "unknown";
  if (ua.includes("openai") || ua.includes("chatgpt")) return "chatgpt";
  if (ua.includes("claude") || ua.includes("anthropic")) return "claude";
  if (ua.includes("cursor")) return "cursor";
  if (ua.includes("vscode") || ua.includes("copilot")) return "vscode";
  return "other";
}

export function recordToolCall(tool: string, ok: boolean, ms: number, client: string): void {
  const row = usageByTool.get(tool) || { calls: 0, errors: 0, total_ms: 0, by_client: {}, last_call_at: "" };
  row.calls += 1;
  if (!ok) row.errors += 1;
  row.total_ms += ms;
  row.by_client[client] = (row.by_client[client] || 0) + 1;
  row.last_call_at = new Date().toISOString();
  usageByTool.set(tool, row);
  console.log(JSON.stringify({ evt: "tool_call", tool, ok, ms, client }));
}

// Wraps registerTool so every tool registered afterwards on this server is counted.
// Call it right after creating the McpServer, before any tool is registered.
export function countToolCalls(server: any, client: string): void {
  const register = server.registerTool.bind(server);
  server.registerTool = (name: string, config: unknown, handler: (...args: any[]) => any) =>
    register(name, config, async (...args: any[]) => {
      const started = performance.now();
      let ok = false;
      try {
        const result = await handler(...args);
        ok = !(result && result.isError);
        return result;
      } finally {
        recordToolCall(name, ok, Math.round(performance.now() - started), client);
      }
    });
}

export function usageReport() {
  const tools = [...usageByTool.entries()]
    .sort((a, b) => b[1].calls - a[1].calls)
    .map(([tool, r]) => ({ tool, calls: r.calls, errors: r.errors, avg_ms: Math.round(r.total_ms / r.calls), by_client: r.by_client, last_call_at: r.last_call_at }));
  return {
    since: usageStartedAt,
    total_calls: tools.reduce((n, t) => n + t.calls, 0),
    tools,
    note: "Counts since this server instance started. Full history is in the Railway logs (search for tool_call).",
  };
}

// True when the request carries the USAGE_TOKEN, as a Bearer header or a ?key= parameter.
export function usageTokenMatches(given: string | undefined): boolean {
  const want = process.env.USAGE_TOKEN;
  if (!want || !given) return false;
  const a = Buffer.from(given.trim());
  const b = Buffer.from(want.trim());
  return a.length === b.length && timingSafeEqual(a, b);
}
