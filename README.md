# RocketBids AI sitework calculators (MCP server)

[![M8ven Score](https://m8ven.ai/badge/mcp/jackdarip-rocketbids-earthwork-mcp-vswqu9?v=da2bcc34dc52f85a6c67f314445cce9e)](https://m8ven.ai/mcp/jackdarip-rocketbids-earthwork-mcp-vswqu9?s=readme) [![mcptry](https://mcptry.com/badge/io.github.JackDarip/rocketbids-earthwork)](https://mcptry.com/servers/io.github.JackDarip/rocketbids-earthwork)

Twelve read-only calculations for grading, underground utilities, excavation and paving. Check your client's tool list for availability. [Web calculators and examples](https://rocketbidsai.com/tools/).

| Tool | What to provide |
|---|---|
| `cut_fill_grid` | Existing and proposed square cell-center elevations and cell size |
| `earthwork_balance_haul` | Cut and compacted fill totals, optional trucking and costs |
| `dump_truck_loads` | Material weights, bank or loose yards, truck body and payload |
| `dirt_hauling_cost` | Bank yards, distance, loaded and return speeds, handling times and rates |
| `excavator_production` | Bucket, fill, cycle and working minutes |
| `excavation_volume` | Trench or pit dimensions and specified geometry |
| `trench_slope` | Simple US geometry with a competent person's classification, up to 20 ft |
| `pipe_bedding` | Length, width, actual pipe OD and bedding depths |
| `trench_backfill` | Trench cross-section, total embedment height and OD |
| `dirt_volume` | Area, thickness and settling allowance |
| `gravel_tonnage` | Area, depth and aggregate density |
| `asphalt_tonnage` | Area, compacted mix thickness and density |

Each calculator works independently. Use the same material basis when combining results. The grid reports the arithmetic net, while the original balance calculator uses a 1% balance tolerance. For a rectangular pit the server integrates horizontal slices, so non-square pits with four sloping sides can differ from the website's frustum approximation. Use US customary units and short tons. Check quantities against specs and local requirements. No site safety determinations.

The method links go to reference pages. Static campaign labels distinguish calculations without transmitting quantities or identifiers in URLs. The server itself does not send leads or store estimates.

## Balance and haul

Give it cut in bank cubic yards and fill in compacted cubic yards. It returns:

- bank yards needed to make the fill after shrink
- import or export volume (or "balanced" within 1%)
- loose yards and tons hauled, including stripped topsoil
- truckloads by volume and by weight, and which one governs
- cycle time, truck-hours, loads per truck per day and trucks needed to finish in a target number of days
- haul cost and cost per bank yard when you give a truck rate

Every result lists the assumptions it used so you can check them against the geotech report and your own trucks.

**No plans, no surfaces.** The tool does not read PDFs, CAD or LandXML. Quantities come from you. Results are planning estimates.

Prefer a web page? The same math runs in the browser at the [free balance and haul calculator](https://rocketbidsai.com/tools/balance-and-haul-calculator/).

## Use it

Hosted endpoint (no account, no API key, read-only):

```
https://mcp.rocketbidsai.com/mcp
```

- **ChatGPT:** search the plugin directory for **RocketBids AI**.
- **Claude:** Settings → Connectors → Add custom connector → paste the URL above.
- **Any MCP client** that supports streamable HTTP:

```json
{
  "mcpServers": {
    "rocketbids-earthwork": {
      "type": "streamable-http",
      "url": "https://mcp.rocketbidsai.com/mcp"
    }
  }
}
```

Then ask in plain words:

> Cut 12,000 bank CY, fill 8,500 compacted. Do we import or export?

> How many tandem dump loads to haul off 3,000 bank yards?

> 25 minute round trip at $120 an hour. What does the export cost?

## Inputs for `earthwork_balance_haul`

| Input | Unit | Default |
|---|---|---|
| `cut_bank_cy` | bank CY | required |
| `fill_compacted_cy` | compacted CY | required |
| `strip_cy`, `strip_export` | bank CY, true/false | 0, true |
| `shrink_pct`, `swell_pct` | % (native soil) | 15, 25 |
| `import_shrink_pct`, `import_swell_pct` | % (borrow) | same as native |
| `bank_unit_weight_lb_per_cy` | lb per bank CY | 3,000 |
| `truck` | `tandem_dump`, `end_dump`, `belly_dump`, `custom` | `tandem_dump` |
| `truck_loose_cy`, `truck_payload_tons` | loose CY, tons | per truck type |
| `round_trip_minutes` or `one_way_miles` + `avg_mph` | min, mi, mph | none, 30 mph |
| `load_dump_minutes` | min per cycle | 10 |
| `truck_hourly_rate` | $ per truck-hour | none |
| `hours_per_day`, `haul_days` | hours, days | 10, none |

Truck presets are starting points, not legal limits: tandem 12 CY / 14 t, semi end dump 20 CY / 24 t, belly dump 22 CY / 25 t. Legal payload depends on axles, permits and your state's bridge formula, so override them.

## The math

```
bank CY needed for fill = compacted fill / (1 - shrink)
export (bank CY)        = cut - bank CY needed for fill          (when positive)
import (bank CY)        = (fill - cut x (1 - shrink)) / (1 - borrow shrink)
loose CY hauled         = bank CY x (1 + swell)
tons hauled             = bank CY x unit weight / 2,000
loads                   = max( ceil(loose CY / truck CY), ceil(tons / payload) )
cycle minutes           = round trip + load/dump time
truck-hours             = loads x cycle / 60
```

Example: 12,000 bank CY of cut against 8,500 compacted CY of fill at 15% shrink. The fill needs 8,500 / 0.85 = 10,000 bank CY, so the site exports 2,000 bank CY. At 25% swell that is 2,500 loose CY, or 209 tandem loads by volume. At 3,000 lb per bank yard it is also 3,000 tons, or 215 loads at 14 tons each, so weight governs: 215 loads.

## Glama

[![RocketBids AI Earthwork MCP server](https://glama.ai/mcp/servers/JackDarip/rocketbids-earthwork-mcp/badges/card.svg)](https://glama.ai/mcp/servers/JackDarip/rocketbids-earthwork-mcp)

The server is listed on [Glama](https://glama.ai/mcp/servers/JackDarip/rocketbids-earthwork-mcp). There you can browse its tools, check its quality score, and test it online with the [MCP Inspector](https://glama.ai/mcp/inspector) before you install anything.

## Run it yourself

Node 22.6 or later.

```
npm install
npm test     # unit and local HTTP tests
npm start    # serves http://localhost:8787/mcp
```

`src/engine.ts` is pure functions with no I/O, so you can import it into anything. `src/widget.html` is the result card shown in ChatGPT and other MCP Apps hosts.

## Usage counts

Each tool call writes one log line such as `{"evt":"tool_call","tool":"asphalt_tonnage","ok":true,"ms":3,"client":"claude"}`. `client` is a broad family (chatgpt, claude, cursor, vscode, other, unknown) taken from the request's user agent. No IP address, raw user agent, inputs or results are logged.

To see totals since the server last started, set `USAGE_TOKEN` and open `/usage?key=<token>` (or send `Authorization: Bearer <token>`). With no `USAGE_TOKEN` set, `/usage` returns 404. The logs keep the full history, so search them for `tool_call` to count calls across restarts.

Site visits from each tool arrive with `utm_source=rocketbids_mcp` and `utm_content=<tool name>`.

## About

Built by [RocketBids AI](https://rocketbidsai.com/), estimating software for heavy civil, sitework and underground utility contractors. Questions or a wrong number: [rocketbidsai.com/support](https://rocketbidsai.com/support/).

MIT licensed.
