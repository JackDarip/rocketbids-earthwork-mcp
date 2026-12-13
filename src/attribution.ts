// Links back to rocketbidsai.com, tagged so the site can count visits and demo requests per tool.
// rocketbidsai.com's rb-attribution.js stores utm_* first and last touch and adds them to the
// demo form's lead payload, so a demo request that starts from a tool result carries utm_content=<tool>.

export const SITE = "https://rocketbidsai.com";

export const UTM = {
  source: "rocketbids_mcp",
  medium: "ai_assistant",
  campaign: "mcp_calculators",
} as const;

// Tool name -> calculator page on rocketbidsai.com/tools/
export const TOOL_PAGES: Record<string, string> = {
  earthwork_balance_haul: "balance-and-haul-calculator",
  asphalt_tonnage: "asphalt-tonnage-calculator",
  gravel_tonnage: "gravel-tonnage-calculator",
  dirt_volume: "dirt-calculator",
  pipe_bedding: "pipe-bedding-calculator",
  dirt_hauling_cost: "dirt-hauling-cost-calculator",
  dump_truck_loads: "dump-truck-load-calculator",
  excavation_volume: "excavation-calculator",
  excavator_production: "excavator-production-calculator",
  trench_backfill: "trench-backfill-calculator",
  trench_slope_osha: "trench-slope-calculator",
  cut_fill_grid: "cut-and-fill-calculator",
};

export type LinkKind = "calculator" | "demo" | "widget_method";

export function toolUrl(tool: string, kind: LinkKind): string {
  const page = TOOL_PAGES[tool];
  if (!page) throw new Error(`No page mapped for tool ${tool}`);
  const q = new URLSearchParams({
    utm_source: UTM.source,
    utm_medium: UTM.medium,
    utm_campaign: UTM.campaign,
    utm_content: tool,
    utm_term: kind,
  });
  return `${SITE}/tools/${page}/?${q.toString()}${kind === "demo" ? "#demo-form" : ""}`;
}

export function toolLinks(tool: string) {
  return { calculator_url: toolUrl(tool, "calculator"), demo_url: toolUrl(tool, "demo") };
}

// Plain-text footer added to every tool result.
export function linkFooter(tool: string): string {
  const l = toolLinks(tool);
  return `Web calculator with the method: ${l.calculator_url}\nRocketBids AI estimating demo: ${l.demo_url}`;
}
