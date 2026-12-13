import express from "express";
import { readFileSync } from "node:fs";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { z } from "zod";
import { balanceAndHaul, InputError, type BalanceHaulResult } from "./engine.ts";
import { toolLinks, linkFooter } from "./attribution.ts";
import { CALC_TOOLS, EARTHWORK_DESCRIPTION, roundDeep } from "./tools.ts";

const VERSION = "1.1.0";
const WIDGET_URI = "ui://rocketbids/earthwork-balance-haul-v1.html";
const MCP_APP_MIME = "text/html;profile=mcp-app";
const widgetHtml = readFileSync(new URL("./widget.html", import.meta.url), "utf8");

function summarize(r: BalanceHaulResult): string {
  const b = r.balance;
  const lines: string[] = [];
  if (b.status === "export") lines.push(`Site exports about ${b.export_bank_cy.toLocaleString()} bank CY.`);
  else if (b.status === "import") lines.push(`Site needs about ${b.import_bank_cy.toLocaleString()} bank CY of import.`);
  else lines.push("Site is balanced within 1%.");
  lines.push(`Cut ${b.cut_bank_cy.toLocaleString()} bank CY; fill ${b.fill_compacted_cy.toLocaleString()} compacted CY needs ${b.bank_cy_needed_for_fill.toLocaleString()} bank CY at ${r.assumptions.shrink_pct}% shrink.`);
  for (const l of r.legs) lines.push(`${l.label}: ${l.bank_cy.toLocaleString()} bank CY = ${l.loose_cy.toLocaleString()} loose CY, ${l.tons.toLocaleString()} tons, ${l.loads} loads (governed by ${l.governed_by}).`);
  if (r.haul) {
    const h = r.haul;
    lines.push(`Cycle ${h.cycle_minutes} min, ${h.truck_hours} truck-hours, ${h.loads_per_truck_per_day} loads per truck per day.`);
    if (h.trucks_needed_for_target_days !== null) lines.push(`Trucks needed for target duration: ${h.trucks_needed_for_target_days}.`);
    if (h.haul_cost !== null) lines.push(`Haul cost about $${h.haul_cost.toLocaleString()}${h.cost_per_bank_cy_hauled !== null ? ` ($${h.cost_per_bank_cy_hauled.toFixed(2)}/bank CY hauled)` : ""}.`);
  }
  lines.push(`Assumptions: ${JSON.stringify(r.assumptions)}`);
  if (r.warnings.length) lines.push(`Notes: ${r.warnings.join(" ")}`);
  return lines.join("\n");
}

// One JSON line per tool call, for per-tool usage counts in Railway logs. No IPs or inputs are logged.
function logCall(tool: string, client: string, ok: boolean, started: number) {
  console.log(JSON.stringify({ evt: "tool_call", tool, ok, ms: Date.now() - started, client, v: VERSION }));
}

// Client family from the User-Agent, for usage counts only.
function clientFamily(ua: string | undefined): string {
  const u = (ua || "").toLowerCase();
  if (u.includes("claude") || u.includes("anthropic")) return "claude";
  if (u.includes("openai") || u.includes("chatgpt")) return "openai";
  return "other";
}

const INSTRUCTIONS =
  "Heavy civil and sitework estimating calculators from RocketBids AI. Pick the one tool that matches the question: " +
  "earthwork_balance_haul when the user has total cut and fill quantities; cut_fill_grid when they have grid elevations; " +
  "excavation_volume, trench_backfill, trench_slope_osha and pipe_bedding for trenches and pits; dirt_volume, gravel_tonnage and " +
  "asphalt_tonnage for material quantities from dimensions; dump_truck_loads, dirt_hauling_cost and excavator_production for trucks, " +
  "haul cost and digging rate. Every result includes a link to the matching web calculator.";

function buildServer(client = "other"): McpServer {
  const server = new McpServer({ name: "rocketbids-earthwork", version: VERSION }, { instructions: INSTRUCTIONS });

  server.registerResource(
    "earthwork-balance-haul-widget",
    WIDGET_URI,
    { title: "Earthwork Balance + Haul result view", mimeType: MCP_APP_MIME },
    async () => ({
      contents: [{
        uri: WIDGET_URI,
        mimeType: MCP_APP_MIME,
        text: widgetHtml,
        _meta: { ui: { prefersBorder: true, csp: { connectDomains: [], resourceDomains: [] } } },
      }],
    }),
  );

  server.registerTool(
    "earthwork_balance_haul",
    {
      title: "Earthwork balance and haul",
      description: EARTHWORK_DESCRIPTION,
      inputSchema: {
        cut_bank_cy: z.number().min(0).describe("Total cut, in bank (in-place) cubic yards."),
        fill_compacted_cy: z.number().min(0).describe("Total fill, in compacted cubic yards."),
        strip_cy: z.number().min(0).optional().describe("Topsoil or unsuitable material stripped, bank CY. Default 0."),
        strip_export: z.boolean().optional().describe("True if strip is hauled off site (default), false if stockpiled on site."),
        shrink_pct: z.number().min(0).max(59).optional().describe("Shrink from bank to compacted for native soil, percent. Default 15."),
        swell_pct: z.number().min(0).max(99).optional().describe("Swell from bank to loose for native soil, percent. Default 25."),
        import_shrink_pct: z.number().min(0).max(59).optional().describe("Shrink for imported borrow, percent. Defaults to shrink_pct."),
        import_swell_pct: z.number().min(0).max(99).optional().describe("Swell for imported borrow, percent. Defaults to swell_pct."),
        bank_unit_weight_lb_per_cy: z.number().positive().optional().describe("In-place unit weight, lb per bank CY. Default 3000."),
        truck: z.enum(["tandem_dump", "end_dump", "belly_dump", "custom"]).optional().describe("Truck type. Defaults: tandem_dump 12 CY/14 t, end_dump 20 CY/24 t, belly_dump 22 CY/25 t. Default tandem_dump."),
        truck_loose_cy: z.number().positive().optional().describe("Override heaped capacity in loose CY. Required for custom."),
        truck_payload_tons: z.number().positive().optional().describe("Override legal payload in tons. Required for custom."),
        round_trip_minutes: z.number().min(0).optional().describe("Round-trip travel time per load, minutes. Use this or one_way_miles."),
        one_way_miles: z.number().min(0).optional().describe("One-way haul distance, miles. Used if round_trip_minutes is not given."),
        avg_mph: z.number().positive().optional().describe("Average loaded/empty speed for one_way_miles. Default 30."),
        load_dump_minutes: z.number().min(0).optional().describe("Load, dump and wait time per cycle, minutes. Default 10."),
        truck_hourly_rate: z.number().min(0).optional().describe("Truck cost per hour, dollars. Optional; enables haul cost."),
        hours_per_day: z.number().positive().max(24).optional().describe("Working hours per day. Default 10."),
        haul_days: z.number().positive().optional().describe("Target haul duration in working days. Optional; returns trucks needed."),
      },
      annotations: { title: "Earthwork balance and haul", readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
      _meta: { ui: { resourceUri: WIDGET_URI }, "openai/outputTemplate": WIDGET_URI, "openai/toolInvocation/invoking": "Running the earthwork numbers", "openai/toolInvocation/invoked": "Earthwork balance ready" },
    },
    async (args) => {
      const started = Date.now();
      try {
        const result = balanceAndHaul(args);
        logCall("earthwork_balance_haul", client, true, started);
        return {
          content: [{ type: "text", text: summarize(result) + "\n" + linkFooter("earthwork_balance_haul") }],
          structuredContent: { ...(result as unknown as Record<string, unknown>), links: toolLinks("earthwork_balance_haul") },
        };
      } catch (e) {
        logCall("earthwork_balance_haul", client, false, started);
        const msg = e instanceof InputError ? e.message : "The calculation failed unexpectedly. Check that all numbers are valid and try again.";
        if (!(e instanceof InputError)) console.error(e);
        return { isError: true, content: [{ type: "text", text: msg }] };
      }
    },
  );

  for (const t of CALC_TOOLS) {
    server.registerTool(
      t.name,
      { title: t.title, description: t.description, inputSchema: t.inputSchema, annotations: { title: t.title, readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false } },
      async (args: Record<string, unknown>) => {
        const started = Date.now();
        try {
          const raw = t.run(args);
          const text = t.summarize(raw) + "\n" + linkFooter(t.name);
          logCall(t.name, client, true, started);
          return {
            content: [{ type: "text" as const, text }],
            structuredContent: { ...(roundDeep(raw) as Record<string, unknown>), links: toolLinks(t.name) },
          };
        } catch (e) {
          logCall(t.name, client, false, started);
          const msg = e instanceof InputError ? e.message : "The calculation failed unexpectedly. Check that all numbers are valid and try again.";
          if (!(e instanceof InputError)) console.error(e);
          return { isError: true, content: [{ type: "text" as const, text: msg }] };
        }
      },
    );
  }
  return server;
}

export const TOOL_NAMES = ["earthwork_balance_haul", ...CALC_TOOLS.map((t) => t.name)];

const app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "256kb" }));
app.use((req, res, next) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Accept, Authorization, Mcp-Session-Id, Mcp-Protocol-Version, Last-Event-ID");
  res.setHeader("Access-Control-Expose-Headers", "Mcp-Session-Id");
  if (req.method === "OPTIONS") { res.sendStatus(204); return; }
  next();
});

app.get("/", (_req, res) => { res.json({ name: "RocketBids AI earthwork MCP server", version: VERSION, mcp: "/mcp", tools: TOOL_NAMES, ok: true }); });

// OpenAI domain verification. Set OPENAI_APPS_CHALLENGE in Railway to the token from the submission portal.
app.get("/.well-known/openai-apps-challenge", (_req, res) => {
  const t = process.env.OPENAI_APPS_CHALLENGE;
  if (!t) { res.status(404).type("text/plain").send("not configured"); return; }
  res.type("text/plain").send(t.trim());
});

app.post("/mcp", async (req, res) => {
  const server = buildServer(clientFamily(req.get("user-agent")));
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  res.on("close", () => { transport.close(); server.close(); });
  try {
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (e) {
    console.error(e);
    if (!res.headersSent) res.status(500).json({ jsonrpc: "2.0", error: { code: -32603, message: "Internal server error" }, id: null });
  }
});
app.all("/mcp", (_req, res) => { res.status(405).set("Allow", "POST, OPTIONS").json({ jsonrpc: "2.0", error: { code: -32000, message: "Method not allowed. Use POST." }, id: null }); });
app.use((_req, res) => { res.status(404).json({ error: "Not found" }); });

const port = Number(process.env.PORT || 8787);
app.listen(port, () => console.log(`RocketBids earthwork MCP server on :${port}/mcp`));
