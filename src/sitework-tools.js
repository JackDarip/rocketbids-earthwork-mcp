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
  length_ft: length_ft.optional(), width_ft: positive().optional().describe("Width in feet when giving length."),
  area_sy: positive(1e10).optional().describe("Square yards instead of length and width."),
  depth_in: positive().describe("Layer thickness in inches."), extra_pct
};
const supplier = {
  price_per_ton: zeroUp().optional().describe("Quoted price per short ton. Omit if unknown."),
  tons_per_truck: payload_tons.optional()
};
const rock = positive(100).default(1.4).describe("Short tons per cubic yard. Example 1.4 for crushed rock.");
const pipe_od_in = positive().describe("Actual pipe outside diameter in inches, not nominal size.");
const elevations = z.array(z.number().min(-1e5).max(1e5)).min(1).max(2500);
const verify = "Check density, compaction, waste, capacity and pricing with the supplier.";
const geometry = "Quantity estimate only. Have a competent person verify site conditions and protective systems. Volume alone does not establish a safe excavation or legal truck payload.";

export const catalog = {
  excavation_volume: {
    title: "Trench or pit excavation", page: "excavation",
    description: "Calculate excavation from trench or pit dimensions and a specified slope. Returns bank and loose CY, top dimensions, optional volume loads and trench pipe displacement.",
    fields: { ...trench, shape: z.enum(["trench","pit"]), slope_h_per_v, swell_pct,
      truck_loose_cy: truck_loose_cy.optional(), pipe_od_in: zeroUp().default(0).describe("Trench pipe OD in inches, 0 if none.") },
    note: geometry
  },
  cut_fill_grid: {
    title: "Grid cut and fill", page: "cut-and-fill",
    description: "Estimate cut, compacted fill and net haul from matching square cell-center elevation series. For known cut and fill totals use earthwork_balance_haul.",
    fields: { cell_size_ft: positive(), existing_ft: elevations.describe("Existing cell-center elevations in feet, row order."),
      proposed_ft: elevations.describe("Proposed elevations, same order and datum as existing."), shrink_pct, swell_pct },
    note: "Equal-area cell centers. A small net here may fall inside the separate balance tool’s 1% tolerance. Same shrink and swell assumed for borrow and native soil. Validate against surveyed surfaces."
  },
  asphalt_tonnage: {
    title: "Asphalt tonnage", page: "asphalt-tonnage",
    description: "Estimate hot mix short tons, waste, optional truckloads and material cost from compacted depth and area in square yards or length and width in feet.",
    fields: { ...layerFields, density_lb_ft3: positive(500).default(145).describe("Compacted mix density in lb per cubic foot. Example 145."), ...supplier },
    note: verify
  },
  gravel_tonnage: {
    title: "Gravel and aggregate base", page: "gravel-tonnage",
    description: "Estimate gravel, sand or aggregate base yards, short tons, optional loads and cost from area and layer depth.",
    fields: { ...layerFields, tons_per_cy: positive(100).default(2).describe("Short tons per CY on the specified volume basis. Default 2 for compacted base. Supply the actual density for other materials."), ...supplier },
    note: verify
  },
  dirt_volume: {
    title: "Dirt and topsoil volume", page: "dirt",
    description: "Estimate fill dirt or topsoil order volume, short tons and optional volume loads from area, depth and a settling allowance.",
    fields: { ...layerFields, tons_per_cy: positive(100).default(1.2).describe("Short tons per order CY. Example 1.2 for fill dirt."), truck_loose_cy: truck_loose_cy.optional() },
    note: verify
  },
  pipe_bedding: {
    title: "Pipe bedding", page: "pipe-bedding",
    description: "Calculate bedding rock around a pipe in a constant-width zone. Deduct the pipe OD and include optional waste.",
    fields: { length_ft, width_in: positive().describe("Constant zone width in inches. For uniformly sloped walls use the mean width across embedment."), pipe_od_in,
      below_in: zeroUp().describe("Bedding below pipe in inches."), cover_in: zeroUp().describe("Bedding above pipe crown in inches."), tons_per_cy: rock, extra_pct },
    note: "Confirm bedding dimensions, pipe OD and rock density against project specifications."
  },
  trench_slope: {
    title: "Simple trench slope quantities", page: "trench-slope",
    description: "Estimate simple trench geometry and yards using US OSHA Appendix B Table B-1 and a competent person's supplied classification. No soil classification, design or safety certification.",
    fields: { ...trench, classification: z.enum(["stable_rock","A","B","C"]).describe("Single material classification already established by a competent person."), swell_pct },
    note: "US simple-slope estimating reference only. Never use as permission to enter. A competent person must assess classification, layers, distress, surcharge and water. Other conditions may require flatter slopes or additional protection."
  },
  trench_backfill: {
    title: "Trench backfill and spoil", page: "trench-backfill",
    description: "Calculate compacted trench backfill above the embedment zone, rock net of pipe, native reuse, import and spoil to haul.",
    fields: { ...trench, slope_h_per_v, pipe_od_in, embedment_in: positive().describe("Total height from bottom to top of embedment, including pipe, inches."),
      native_suitable: z.boolean().default(true).describe("Assume suitable native reuse unless specified otherwise."), shrink_pct, swell_pct },
    note: "Confirm suitability and shrink with geotechnical data. Same shrink assumed for imported material. " + geometry
  },
  excavator_production: {
    title: "Excavator production", page: "excavator-production",
    description: "Calculate excavator loose and bank cubic yards per hour and day from bucket capacity, fill, effective time and cycle. Optionally estimate working days.",
    fields: { bucket_cy: positive().describe("Heaped bucket capacity in loose CY."), fill_pct: positive(200).describe("Bucket fill percent, e.g. 90."),
      cycle_seconds: positive().describe("Seconds to dig, swing, dump and return."), working_minutes: positive(60).describe("Productive minutes per hour."),
      swell_pct, hours_per_day, quantity_bank_cy: zeroUp(1e10).optional() },
    note: "Check cycle times and truck availability against job records."
  },
  dump_truck_loads: {
    title: "Dump truck loads by weight and volume", page: "dump-truck-load",
    description: "Count loads for a single bank or loose stockpile quantity using unit weights and truck limits. Reports the controlling constraint. For cut versus fill use earthwork_balance_haul.",
    fields: { quantity_cy: positive(1e10), basis: z.enum(["bank","loose"]), truck_loose_cy, payload_tons,
      material: z.enum(Object.keys(materials)).optional().describe("Optional approximate weight preset. Supplied unit weights override preset values."),
      bank_lb_cy: positive().optional().describe("Pounds per bank CY for in-place quantities."),
      loose_lb_cy: positive().optional().describe("Pounds per loose CY.") },
    note: "Check scale tickets, actual material weights and the truck's permitted payload."
  },
  dirt_hauling_cost: {
    title: "Dirt hauling cost", page: "dirt-hauling-cost",
    description: "Price a known bank quantity using separate loaded and return speeds, loading and dumping times, hourly rate and disposal fees. Optionally apply a payload-based load minimum.",
    fields: { bank_cy: positive(1e10), swell_pct, truck_loose_cy, one_way_miles: zeroUp(), loaded_mph: positive(200), empty_mph: positive(200),
      load_minutes: zeroUp().describe("Load plus queue time per cycle."), dump_minutes: zeroUp(), hourly_rate: zeroUp().describe("Truck rate per hour."),
      dump_fee_per_load: zeroUp().default(0), hours_per_day, minimum_loads: z.number().int().positive().max(1e10).optional().describe("Verified load minimum from weight or dispatch constraints for this same quantity.") },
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
