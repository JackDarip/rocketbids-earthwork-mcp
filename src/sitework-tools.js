import { z } from "zod";
import { calculations, EstimateError, materials } from "./sitework.js";

const positive = (max = 1e8) => z.number().min(0.000001).max(max);
const zeroUp = (max = 1e8) => z.number().min(0).max(max);
const swell_pct = zeroUp(300).default(25).describe("Bank to loose swell percent. Example default 25.");
const shrink_pct = zeroUp(95).default(15).describe("Bank to compacted shrink percent. Example default 15.");
const extra_pct = zeroUp(200).default(0).describe("Extra percent for waste or settling, default 0. Avoid counting compaction twice.");
const hours_per_day = positive(24).default(10).describe("Hours per workday. Default 10.");
const truck_loose_cy = positive(10000).describe("Truck body capacity in loose cubic yards.");
const payload_tons = positive(10000).describe("User supplied payload limit in US short tons.");
const length_ft = positive().describe("Horizontal length in feet.");
const trench = { length_ft, bottom_width_ft: positive().describe("Bottom width in feet."), depth_ft: positive().describe("Vertical depth in feet.") };
const slope_h_per_v = zeroUp(100).describe("Specified horizontal run per unit vertical rise. Zero for vertical geometry. Never infer a safe slope.");
const layerFields = {
  length_ft: length_ft.optional().describe("Length in feet when supplying dimensions."), width_ft: positive().optional().describe("Width in feet when giving length."),
  area_sy: positive(1e10).optional().describe("Square yards instead of length and width."),
  depth_in: positive().describe("Layer thickness in inches."), extra_pct
};
const supplier = {
  price_per_ton: zeroUp().optional().describe("Quoted price per short ton. Omit if unknown."),
  tons_per_truck: payload_tons.optional().describe("Usable short tons per truck for the order.")
};
const rock = positive(100).default(1.4).describe("Short tons per cubic yard. Example 1.4 for crushed rock.");
const pipe_od_in = positive().describe("Actual pipe outside diameter in inches, not nominal size.");
const elevations = z.array(z.number().min(-1e5).max(1e5)).min(1).max(2500);
const verify = "Check density, compaction, waste, capacity and pricing with the supplier.";
const geometry = "Quantity estimate only. Have a competent person verify site conditions and protective systems. Volume alone does not establish a safe excavation or legal truck payload.";

export const catalog = {
  excavation_volume: {
    title: "Trench and pit excavation volume", page: "excavation",
    description: "Use this when the question is how many yards to dig for a trench, footing or rectangular pit. Uses length, bottom width, depth and specified side slope to give bank yards, loose yards after swell and optional volume loads. Trench ends are vertical. Pits slope on all four sides. Use trench_backfill for native reuse and spoil above pipe embedment.",
    fields: { ...trench, shape: z.enum(["trench","pit"]).describe("Trench has vertical ends. Pit includes slopes at both ends."), slope_h_per_v, swell_pct,
      truck_loose_cy: truck_loose_cy.optional().describe("Volume capacity per truck in loose cubic yards."), pipe_od_in: zeroUp().default(0).describe("Trench pipe OD in inches, 0 if none.") },
    note: geometry
  },
  cut_fill_grid: {
    title: "Cut and fill from grid elevations", page: "cut-and-fill",
    description: "Use this when an estimator has existing and proposed elevations at square grid cell centers and needs cut, fill or net import or export for a pad or grading job. Uses paired elevations and cell size in feet. For cut and fill totals use earthwork_balance_haul. Does not read contour plans, LandXML or grid corner elevations.",
    fields: { cell_size_ft: positive().describe("Side of each square grid cell in feet, e.g. 25."), existing_ft: elevations.describe("Existing cell-center elevations in feet, row order."),
      proposed_ft: elevations.describe("Proposed elevations, same order and datum as existing."), shrink_pct, swell_pct },
    note: "Equal-area cell centers. The separate balance tool uses a tolerance of one bank yard or 1% of the larger bank volume, whichever is greater. Same shrink and swell assumed for borrow and native soil. Validate against surveyed surfaces."
  },
  asphalt_tonnage: {
    title: "Asphalt tonnage and material cost", page: "asphalt-tonnage",
    description: "Use this when a paving contractor needs tons of asphalt or hot mix (HMA) for a road, overlay or parking lot. Uses area or dimensions, compacted lift thickness and mix density. Returns short tons before and after waste, optional truckloads and material cost at a quoted plant price. Calculate aggregate base separately.",
    fields: { ...layerFields, density_lb_ft3: positive(500).default(145).describe("Compacted mix density in lb per cubic foot. Example 145."), ...supplier },
    note: verify
  },
  gravel_tonnage: {
    title: "Gravel and aggregate base tonnage", page: "gravel-tonnage",
    description: "Use this when ordering gravel, road base, crushed rock or sand for an area and layer depth. Returns cubic yards, short tons, optional truckloads and material cost. Match the density to loose or compacted depth. For bedding around a pipe use pipe_bedding.",
    fields: { ...layerFields, tons_per_cy: positive(100).default(2).describe("Short tons per CY on the specified volume basis. Default 2 for compacted base. Supply the actual density for other materials."), ...supplier },
    note: verify
  },
  dirt_volume: {
    title: "Fill dirt and topsoil quantities", page: "dirt",
    description: "Use this when a user asks how many yards or tons of fill dirt or topsoil to order for a pad, lot or landscaped area. Uses area or dimensions, layer depth, soil density and optional settling allowance. Returns order volume, weight and optional volume loads. For balancing on-site cut against fill use earthwork_balance_haul.",
    fields: { ...layerFields, tons_per_cy: positive(100).default(1.2).describe("Short tons per order CY. Example 1.2 for fill dirt."), truck_loose_cy: truck_loose_cy.optional().describe("Volume capacity per truck in loose cubic yards.") },
    note: verify
  },
  pipe_bedding: {
    title: "Pipe bedding stone and cover", page: "pipe-bedding",
    description: "Use this when a sewer, water or storm drain estimator needs bedding rock, haunching and cover around a pipe. Uses run length, zone width, actual outside diameter and depths below and above the pipe. Deducts pipe displacement and returns net cubic yards, order quantity with waste and short tons. Excludes final backfill above the pipe zone.",
    fields: { length_ft, width_in: positive().describe("Constant zone width in inches. For uniformly sloped walls use the mean width across embedment."), pipe_od_in,
      below_in: zeroUp().describe("Bedding below pipe in inches."), cover_in: zeroUp().describe("Bedding above pipe crown in inches."), tons_per_cy: rock, extra_pct },
    note: "Confirm bedding dimensions, pipe OD and rock density against project specifications."
  },
  trench_slope: {
    title: "Simple trench slope quantities", page: "trench-slope",
    description: "Use this when estimating top width, layback per side or excavation yards for a simple US trench up to 20 ft deep using a competent person's existing soil classification and OSHA Appendix B Table B-1. For a specified slope ratio use excavation_volume. Cannot classify soil, design protection or determine whether entry is safe.",
    fields: { ...trench, classification: z.enum(["stable_rock","A","B","C"]).describe("Single material classification already established by a competent person."), swell_pct },
    note: "US simple-slope estimating reference only. Never use as permission to enter. A competent person must assess classification, layers, distress, surcharge and water. Other conditions may require flatter slopes or additional protection."
  },
  trench_backfill: {
    title: "Trench backfill, reuse and spoil", page: "trench-backfill",
    description: "Use this when estimating how much excavated material can go back in a utility trench and how much spoil to haul away or borrow to bring in. Uses trench dimensions, specified side slope, pipe OD and total embedment height. Returns compacted backfill above the pipe zone, bank yards to reuse or import, and loose spoil after swell. For a bedding stone order use pipe_bedding.",
    fields: { ...trench, slope_h_per_v, pipe_od_in, embedment_in: positive().describe("Total height from bottom to top of embedment, including pipe, inches."),
      native_suitable: z.boolean().default(true).describe("Assume suitable native reuse unless specified otherwise."), shrink_pct, swell_pct },
    note: "Confirm suitability and shrink with geotechnical data. Same shrink assumed for imported material. " + geometry
  },
  excavator_production: {
    title: "Excavator production and digging time", page: "excavator-production",
    description: "Use this when estimating how many yards an excavator can dig per hour or shift, or days to excavate a known bank quantity. Uses bucket capacity, fill factor, cycle seconds, productive minutes and swell. Reports loose and bank production. Does not estimate truck travel time or equipment rental rates.",
    fields: { bucket_cy: positive().describe("Heaped bucket capacity in loose CY."), fill_pct: positive(200).describe("Bucket fill percent, e.g. 90."),
      cycle_seconds: positive().describe("Seconds to dig, swing, dump and return."), working_minutes: positive(60).describe("Productive minutes per hour."),
      swell_pct, hours_per_day, quantity_bank_cy: zeroUp(1e10).optional().describe("In-place yards to dig. Supply for duration.") },
    note: "Check cycle times and truck availability against job records."
  },
  dump_truck_loads: {
    title: "Dump truck loads by weight and volume", page: "dump-truck-load",
    description: "Use this when a user asks how many dump truck trips it takes to move a known bank or loose quantity, including a stockpile. Uses material unit weights or a supported preset, truck body capacity and payload to compare trips by volume and by weight. Reports which limit governs. For fleet size by a deadline use earthwork_balance_haul.",
    fields: { quantity_cy: positive(1e10).describe("Material volume in cubic yards before any conversion."), basis: z.enum(["bank","loose"]).describe("Bank for in-place material, loose for excavated material. Confirm if unclear."), truck_loose_cy, payload_tons,
      material: z.enum(Object.keys(materials)).optional().describe("Optional approximate weight preset. Supplied unit weights override preset values."),
      bank_lb_cy: positive().optional().describe("Pounds per bank CY for in-place quantities."),
      loose_lb_cy: positive().optional().describe("Pounds per loose CY.") },
    note: "Check scale tickets, actual material weights and the truck's permitted payload."
  },
  dirt_hauling_cost: {
    title: "Dirt hauling cost per load and bank yard", page: "dirt-hauling-cost",
    description: "Use this when pricing a known haul quantity per load, per bank cubic yard or in total from one-way miles, loaded and empty speeds, load and dump times, truck hourly rate and optional disposal fee. Returns cycle time and truck-hours. Counts loads by volume unless a higher verified minimum is supplied. For net import or export from cut and fill totals use earthwork_balance_haul.",
    fields: { bank_cy: positive(1e10).describe("In-place cubic yards to haul before swell."), swell_pct, truck_loose_cy,
      one_way_miles: zeroUp().describe("Distance to the dump, one direction in miles."),
      loaded_mph: positive(200).describe("Average outbound speed in mph with a load."),
      empty_mph: positive(200).describe("Average return speed in mph empty."),
      load_minutes: zeroUp().describe("Load plus queue time per cycle."), dump_minutes: zeroUp().describe("Minutes to unload and wait at destination per trip."), hourly_rate: zeroUp().describe("Truck rate per hour."),
      dump_fee_per_load: zeroUp().default(0).describe("Disposal charge per trip in the same currency as hourly rate, default zero."), hours_per_day, minimum_loads: z.number().int().positive().max(1e10).optional().describe("Verified load minimum from weight or dispatch constraints for this same quantity.") },
    note: "Volume-based unless a higher load minimum is supplied. Verify payload and rates. Costs use the same currency as the rate."
  }
};

export function registerSitework(server) {
  for (const [name, spec] of Object.entries(catalog)) {
    const method = "https://rocketbidsai.com/tools/" + spec.page + "-calculator/?utm_source=rocketbids_mcp&utm_medium=referral&utm_campaign=sitework&utm_content=" + name;
    server.registerTool(name, {
      title: spec.title, description: spec.description, inputSchema: z.strictObject(spec.fields),
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }
    }, async args => {
      try {
        const raw = calculations[name](args);
        const results = {};
        for (const [key, value] of Object.entries(raw)) {
          if (typeof value === "number" && (!Number.isFinite(value) || Math.abs(value) > Number.MAX_SAFE_INTEGER)) {
            throw new EstimateError("Result outside supported range. Check input units and project size.");
          }
          results[key] = typeof value === "number" ? Number(value.toPrecision(12)) : value;
        }
        const { existing_ft, proposed_ft, ...assumptions } = args;
        const note = "Planning estimate. " + spec.note;
        const lines = Object.entries(results).map(([k,v]) => k.replaceAll("_"," ") + ": " + v);
        const message = [spec.title, ...lines, "Inputs including defaults: " + JSON.stringify(assumptions),
          note, "Formula and worked example: " + method].join("\n");
        return { content: [{ type: "text", text: message }], structuredContent: { results, assumptions, note, method } };
      } catch (error) {
        const text = error instanceof EstimateError ? error.message : "Unable to estimate. Check dimensions and units.";
        return { isError: true, content: [{ type: "text", text }] };
      }
    });
  }
}
