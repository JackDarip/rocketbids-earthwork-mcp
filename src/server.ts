import express from "express";
import { readFileSync } from "node:fs";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { z } from "zod";
import { balanceAndHaul, InputError, type BalanceHaulResult } from "./engine.ts";
import { catalog, registerSitework } from "./sitework-tools.js";
import { countToolCalls, usageClientFamily, usageReport, usageTokenMatches } from "./usage.ts";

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

function buildServer(client: string): McpServer {
  const server = new McpServer({ name: "rocketbids-earthwork", version: VERSION });
  countToolCalls(server, client);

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
      description: "Use this when cut and compacted fill totals are known and the question is how much borrow to import, excess dirt to export, or how many trucks are needed to finish by a deadline. Applies shrink, swell, optional separate stripping and truck limits. Returns bank and loose yards, loads, truck-hours and optional haul cost. For a stated export only, fill is zero. For a stated borrow-only fill, cut is zero. For an existing stockpile with unit weights use dump_truck_loads. Cannot read plans or surface files.",
      inputSchema: {
        cut_bank_cy: z.number().min(0).describe("Usable cut in bank (in-place) cubic yards. Exclude separately reported strip."),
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
        round_trip_minutes: z.number().min(0).optional().describe("Round-trip travel minutes excluding handling. If cycle already includes all handling, enter the cycle here and set load_dump_minutes to 0. Use this or one_way_miles."),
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
      try {
        const result = balanceAndHaul(args);
        return { content: [{ type: "text", text: summarize(result) }], structuredContent: result as unknown as Record<string, unknown> };
      } catch (e) {
        const msg = e instanceof InputError ? e.message : "The calculation failed unexpectedly. Check that all numbers are valid and try again.";
        if (!(e instanceof InputError)) console.error(e);
        return { isError: true, content: [{ type: "text", text: msg }] };
      }
    },
  );
  registerSitework(server);
  return server;
}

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

app.get("/", (_req, res) => { res.json({ name: "RocketBids AI earthwork MCP server", version: VERSION, mcp: "/mcp", tools: ["earthwork_balance_haul", ...Object.keys(catalog)], ok: true }); });

// OpenAI domain verification. Set OPENAI_APPS_CHALLENGE in Railway to the token from the submission portal.
app.get("/.well-known/openai-apps-challenge", (_req, res) => {
  const t = process.env.OPENAI_APPS_CHALLENGE;
  if (!t) { res.status(404).type("text/plain").send("not configured"); return; }
  res.type("text/plain").send(t.trim());
});

// Per-calculator usage counts since this instance started. Off unless USAGE_TOKEN is set in Railway.
app.get("/usage", (req, res) => {
  if (!process.env.USAGE_TOKEN) { res.status(404).json({ error: "Not found" }); return; }
  const auth = req.get("authorization") || "";
  const given = auth.startsWith("Bearer ") ? auth.slice(7) : typeof req.query.key === "string" ? req.query.key : undefined;
  if (!usageTokenMatches(given)) { res.status(401).json({ error: "Unauthorized" }); return; }
  res.set("Cache-Control", "no-store").json(usageReport());
});

app.post("/mcp", async (req, res) => {
  const server = buildServer(usageClientFamily(req.get("user-agent")));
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
