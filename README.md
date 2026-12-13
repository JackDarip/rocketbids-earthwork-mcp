# RocketBids AI Earthwork Balance + Haul (MCP server)

[![M8ven Score](https://m8ven.ai/badge/mcp/jackdarip-rocketbids-earthwork-mcp-vswqu9?v=da2bcc34dc52f85a6c67f314445cce9e)](https://m8ven.ai/mcp/jackdarip-rocketbids-earthwork-mcp-vswqu9?s=readme) [![mcptry](https://mcptry.com/badge/io.github.JackDarip/rocketbids-earthwork)](https://mcptry.com/servers/io.github.JackDarip/rocketbids-earthwork)

An MCP server that answers the questions every sitework estimator runs on a napkin: does this site import or export dirt, how many truckloads is that, and what will the haul cost?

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

The server also has 11 more field calculators, from cut and fill grids to OSHA trench slopes and asphalt tonnage. See [More calculators](#more-calculators).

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

## The tool: `earthwork_balance_haul`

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

## More calculators

Version 1.1 adds 11 field calculators. Each is its own tool, and each gives the same numbers as the matching free calculator on rocketbidsai.com (the parity test runs every page's own script against the tool).

| Tool | What it answers | Web version |
|---|---|---|
| `cut_fill_grid` | Cut and fill from a grid of existing and proposed elevations | [Cut and fill calculator](https://rocketbidsai.com/tools/cut-and-fill-calculator/) |
| `excavation_volume` | Bank and loose yards for a trench or pit, with side slopes | [Excavation calculator](https://rocketbidsai.com/tools/excavation-calculator/) |
| `trench_slope_osha` | OSHA Subpart P maximum slope by soil type, top width and volume | [Trench slope calculator](https://rocketbidsai.com/tools/trench-slope-calculator/) |
| `trench_backfill` | Excavation, embedment, compacted backfill, surplus spoil or import | [Trench backfill calculator](https://rocketbidsai.com/tools/trench-backfill-calculator/) |
| `pipe_bedding` | Bedding and embedment rock around a pipe, in CY and tons | [Pipe bedding calculator](https://rocketbidsai.com/tools/pipe-bedding-calculator/) |
| `dirt_volume` | Cubic yards and tons of dirt, fill or topsoil for an area | [Dirt calculator](https://rocketbidsai.com/tools/dirt-calculator/) |
| `gravel_tonnage` | Tons of aggregate base, gravel, rock or sand | [Gravel tonnage calculator](https://rocketbidsai.com/tools/gravel-tonnage-calculator/) |
| `asphalt_tonnage` | Tons of hot mix asphalt, spread rate and loads | [Asphalt tonnage calculator](https://rocketbidsai.com/tools/asphalt-tonnage-calculator/) |
| `dump_truck_loads` | Loads by volume and by legal payload, and which governs | [Dump truck load calculator](https://rocketbidsai.com/tools/dump-truck-load-calculator/) |
| `dirt_hauling_cost` | Haul cycle, truck-hours, cost per load and per bank yard | [Dirt hauling cost calculator](https://rocketbidsai.com/tools/dirt-hauling-cost-calculator/) |
| `excavator_production` | Excavator bank yards per hour and days to dig | [Excavator production calculator](https://rocketbidsai.com/tools/excavator-production-calculator/) |

Every tool takes plain numbers, lists the assumptions it used, and returns a link to the matching web calculator. The input schema for each tool describes every field and default.

## Glama

[![RocketBids AI Earthwork MCP server](https://glama.ai/mcp/servers/JackDarip/rocketbids-earthwork-mcp/badges/card.svg)](https://glama.ai/mcp/servers/JackDarip/rocketbids-earthwork-mcp)

The server is listed on [Glama](https://glama.ai/mcp/servers/JackDarip/rocketbids-earthwork-mcp). There you can browse its tool, check its quality score, and test it online with the [MCP Inspector](https://glama.ai/mcp/inspector) before you install anything.

## Run it yourself

Node 22.6 or later.

```
npm install
npm test     # unit tests, site parity tests and a tool-description check
npm start    # serves http://localhost:8787/mcp
node scripts/build-function.mjs   # single-file build for the hosted server (dist/function.tsx)
```

`src/engine.ts` and `src/calculators.ts` are pure functions with no I/O, so you can import them into anything. `src/tools.ts` holds each calculator's tool name, description and input schema. `src/widget.html` is the result card shown in ChatGPT and other MCP Apps hosts.

## About

Built by [RocketBids AI](https://rocketbidsai.com/), estimating software for heavy civil, sitework and underground utility contractors. Questions or a wrong number: [rocketbidsai.com/support](https://rocketbidsai.com/support/).

MIT licensed.
