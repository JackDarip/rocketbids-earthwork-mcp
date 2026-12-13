// Tool definitions for the calculators in calculators.ts. Each tool has its own name,
// description and input schema so a model can pick the right one from the user's words.

import { z } from "zod";
import {
  asphaltTonnage, gravelTonnage, dirtVolume, pipeBedding, dirtHaulingCost, dumpTruckLoads,
  excavationVolume, excavatorProduction, trenchBackfill, trenchSlope, cutFillGrid,
  GRAVEL_MATERIALS, DIRT_MATERIALS, DUMP_MATERIALS, OSHA_SOILS,
} from "./calculators.ts";

// ---------- formatting ----------

export function roundDeep(v: unknown): unknown {
  if (typeof v === "number") return Number.isInteger(v) ? v : Math.round(v * 100) / 100;
  if (Array.isArray(v)) return v.map(roundDeep);
  if (v && typeof v === "object") {
    const o: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v)) o[k] = roundDeep(x);
    return o;
  }
  return v;
}
const n = (x: number, d = 0) => x.toLocaleString("en-US", { maximumFractionDigits: d, minimumFractionDigits: d });
const usd = (x: number) => "$" + x.toLocaleString("en-US", { maximumFractionDigits: 2, minimumFractionDigits: 2 });
const notes = (w: string[]) => (w.length ? `\nNotes: ${w.join(" ")}` : "");

// ---------- shared schema pieces ----------

const areaFields = {
  length_ft: z.number().positive().optional().describe("Length of the area, feet. Give with width_ft, or give an area instead."),
  width_ft: z.number().positive().optional().describe("Width of the area, feet."),
  area_sq_ft: z.number().positive().optional().describe("Plan area in square feet, instead of length and width."),
};
const enumOf = <T extends Record<string, unknown>>(o: T) => z.enum(Object.keys(o) as [keyof T & string, ...(keyof T & string)[]]);
const matList = (o: Record<string, { label: string; tons_per_cy: number }>) =>
  Object.entries(o).map(([k, v]) => `${k} ${v.tons_per_cy} t/CY`).join(", ");


export interface CalcTool {
  name: string;
  title: string;
  description: string;
  inputSchema: Record<string, z.ZodTypeAny>;
  run: (args: any) => any;
  summarize: (r: any) => string;
}

// ---------- the tools ----------

// Description of the original earthwork_balance_haul tool (registered in server.ts with its widget).
export const EARTHWORK_DESCRIPTION =
  "Calculates a construction site's earthwork balance and trucking from total cut and fill quantities the user provides. " +
  "Takes cut (bank cubic yards), fill (compacted cubic yards), optional strip, shrink and swell percentages, " +
  "truck type and haul time or distance. Returns bank yards needed for fill, import or export volume, " +
  "loose yards and tons hauled, truckloads (by volume and by weight, whichever governs), truck-hours, " +
  "and haul cost if an hourly truck rate is given. Use it when someone asks whether a site imports or " +
  "exports dirt, how many truckloads a dig or grading job needs, or what the haul will cost. " +
  "It does not read plans or surfaces; quantities must come from the user. " +
  "For a single known quantity with no cut and fill balance, use dump_truck_loads (loads) or dirt_hauling_cost (cost); " +
  "for grid elevations use cut_fill_grid.";


export const CALC_TOOLS: CalcTool[] = [
  {
    name: "asphalt_tonnage",
    title: "Asphalt tonnage",
    description:
      "Calculates tons of hot mix asphalt for a paving area: plan area (length x width, square feet or square yards) times compacted " +
      "thickness in inches times density (default 145 lb per cubic foot), plus waste (default 5%). Returns tons, square yards, " +
      "cubic yards, pounds per square yard (spread rate), truckloads and material cost if a price per ton is given. " +
      "Use for parking lots, driveways, roads, overlays and patching. For aggregate base, gravel or sand use gravel_tonnage.",
    inputSchema: {
      ...areaFields,
      area_sq_yd: z.number().positive().optional().describe("Plan area in square yards. Used before area_sq_ft or length x width."),
      thickness_in: z.number().positive().describe("Compacted asphalt thickness, inches."),
      density_lb_per_cf: z.number().positive().optional().describe("Compacted mix density, lb per cubic foot. Default 145."),
      waste_pct: z.number().min(0).max(99).optional().describe("Waste allowance, percent. Default 5."),
      truck_tons: z.number().positive().optional().describe("Tons per truckload. Default 20."),
      price_per_ton: z.number().min(0).optional().describe("Delivered price per ton, dollars. Optional; enables material cost."),
    },
    run: asphaltTonnage,
    summarize: (r) =>
      `About ${n(r.total_tons, 1)} tons of asphalt (${n(r.net_tons, 1)} tons plus ${r.assumptions.waste_pct}% waste).\n` +
      `${n(r.area_sq_ft)} sq ft (${n(r.area_sq_yd, 1)} sq yd) at ${r.thickness_in} in = ${n(r.volume_cy, 1)} CY; spread rate ${n(r.lb_per_sq_yd)} lb/sq yd at ${r.assumptions.density_lb_per_cf} lb/cu ft.\n` +
      `${r.truck_loads} loads at ${r.assumptions.truck_tons} tons per truck.` +
      (r.material_cost !== null ? ` Material cost about ${usd(r.material_cost)}.` : "") + notes(r.warnings),
  },
  {
    name: "gravel_tonnage",
    title: "Gravel, base and sand tonnage",
    description:
      "Calculates tons of aggregate base, gravel, crushed rock, pea gravel or sand to order for an area: length x width (or square feet) " +
      "times depth in inches, converted to cubic yards and then to tons with a material density, plus an allowance for compaction and waste " +
      `(default 10%). Materials: ${matList(GRAVEL_MATERIALS)}. Returns cubic yards, tons, truckloads and cost if a price per ton is given. ` +
      "Use for base course under paving or slabs, driveways, pads and yard rock. For asphalt use asphalt_tonnage; for dirt, fill or topsoil use dirt_volume; " +
      "for bedding around pipe in a trench use pipe_bedding.",
    inputSchema: {
      ...areaFields,
      depth_in: z.number().positive().describe("Depth or lift thickness, inches."),
      material: enumOf(GRAVEL_MATERIALS).optional().describe("Material preset for density. Default aggregate_base_compacted (2.0 t/CY)."),
      tons_per_cy: z.number().positive().optional().describe("Tons per cubic yard. Overrides the material preset."),
      extra_pct: z.number().min(0).max(99).optional().describe("Extra for compaction and waste, percent. Default 10."),
      truck_tons: z.number().positive().optional().describe("Tons per truckload. Default 20."),
      price_per_ton: z.number().min(0).optional().describe("Price per ton, dollars. Optional; enables material cost."),
    },
    run: gravelTonnage,
    summarize: (r) =>
      `About ${n(r.total_tons, 1)} tons of ${r.assumptions.material.toLowerCase()} (${n(r.net_tons, 1)} tons plus ${r.assumptions.extra_pct}%).\n` +
      `${n(r.area_sq_ft)} sq ft at ${r.depth_in} in = ${n(r.volume_cy, 1)} CY at ${r.assumptions.tons_per_cy} t/CY.\n` +
      `${r.truck_loads} loads at ${r.assumptions.truck_tons} tons per truck.` +
      (r.material_cost !== null ? ` Material cost about ${usd(r.material_cost)}.` : "") + notes(r.warnings),
  },
  {
    name: "dirt_volume",
    title: "Dirt volume: cubic yards and tons",
    description:
      "Calculates how much dirt, fill dirt or topsoil is needed to fill, raise or spread over an area: length x width (or square feet) times depth in inches, " +
      "in cubic feet and cubic yards, plus extra for settling (default 10%), converted to tons with a material weight " +
      `(${matList(DIRT_MATERIALS)}), and truckloads by yards per truck (default 12). ` +
      "Use for raising grade, filling low spots, building a pad or spreading topsoil when the user gives dimensions. " +
      "For a dug trench or pit use excavation_volume; for a site with both cut and fill use earthwork_balance_haul or cut_fill_grid.",
    inputSchema: {
      ...areaFields,
      depth_in: z.number().positive().describe("Fill depth, inches."),
      material: enumOf(DIRT_MATERIALS).optional().describe("Material preset for weight. Default fill_dirt_loose (1.2 t/CY)."),
      tons_per_cy: z.number().positive().optional().describe("Tons per cubic yard. Overrides the material preset."),
      extra_pct: z.number().min(0).max(99).optional().describe("Extra for settling and compaction, percent. Default 10."),
      truck_cy: z.number().positive().optional().describe("Cubic yards per truckload. Default 12."),
    },
    run: dirtVolume,
    summarize: (r) =>
      `About ${n(r.total_cy, 1)} CY of dirt (${n(r.net_cy, 1)} CY plus ${r.assumptions.extra_pct}% for settling), about ${n(r.tons, 1)} tons at ${r.assumptions.tons_per_cy} t/CY.\n` +
      `${n(r.area_sq_ft)} sq ft at ${r.depth_in} in = ${n(r.volume_cf)} cu ft. ${r.truck_loads} loads at ${r.assumptions.truck_cy} CY per truck.` + notes(r.warnings),
  },
  {
    name: "pipe_bedding",
    title: "Pipe bedding and embedment material",
    description:
      "Calculates cubic yards and tons of bedding or embedment rock for a pipe trench: trench length and width, pipe outside diameter, " +
      "depth of bedding below the pipe (default 6 in) and cover over the top of the pipe (default 12 in). The pipe's own volume is subtracted. " +
      "Adds waste and overdig (default 10%) and converts to tons (default 1.4 t/CY). Use for sewer line, water line and storm drain pipe bedding, " +
      "haunching and initial backfill quantities. For the whole trench's excavation, spoil and native backfill use trench_backfill.",
    inputSchema: {
      trench_length_ft: z.number().positive().describe("Trench length, feet."),
      trench_width_in: z.number().positive().describe("Trench width at the pipe zone, inches."),
      pipe_od_in: z.number().positive().describe("Pipe outside diameter, inches (for example 8.4 for 8 in PVC SDR 35)."),
      below_pipe_in: z.number().min(0).optional().describe("Bedding depth below the pipe, inches. Default 6."),
      over_pipe_in: z.number().min(0).optional().describe("Cover over the top of the pipe, inches. Default 12."),
      tons_per_cy: z.number().positive().optional().describe("Bedding material weight, tons per cubic yard. Default 1.4."),
      extra_pct: z.number().min(0).max(99).optional().describe("Extra for waste and overdig, percent. Default 10."),
    },
    run: pipeBedding,
    summarize: (r) =>
      `About ${n(r.total_cy, 1)} CY of bedding (${n(r.net_cy, 1)} CY plus ${r.assumptions.extra_pct}%), about ${n(r.tons, 1)} tons at ${r.assumptions.tons_per_cy} t/CY.\n` +
      `Zone ${n(r.zone_height_ft, 2)} ft tall; ${n(r.bedding_cf_per_ft, 2)} cu ft per foot of trench after subtracting the pipe.` + notes(r.warnings),
  },
  {
    name: "dirt_hauling_cost",
    title: "Dirt hauling cost",
    description:
      "Calculates what it costs to truck a known quantity of dirt off site or onto site: bank cubic yards, swell (default 25%), truck capacity " +
      "(default 12 loose CY), one-way miles, loaded and empty speeds, load and dump minutes, truck hourly rate and an optional dump or tipping fee per load. " +
      "Returns cycle time, loads, truck-hours, cost per load, total cost, cost per bank cubic yard and days to finish. " +
      "Use when the haul quantity is already known and the question is cost or time. If the user gives cut and fill and needs to know whether " +
      "the site imports or exports, use earthwork_balance_haul. If the question is only how many loads, use dump_truck_loads.",
    inputSchema: {
      quantity_bank_cy: z.number().positive().describe("Quantity to haul, bank (in-place) cubic yards."),
      one_way_miles: z.number().min(0).describe("One-way haul distance, miles."),
      truck_hourly_rate: z.number().min(0).describe("Truck cost per hour with driver, dollars."),
      swell_pct: z.number().min(0).max(99).optional().describe("Swell from bank to loose, percent. Default 25."),
      truck_loose_cy: z.number().positive().optional().describe("Truck capacity, loose cubic yards. Default 12."),
      loaded_mph: z.number().positive().optional().describe("Average loaded speed, mph. Default 30."),
      empty_mph: z.number().positive().optional().describe("Average empty return speed, mph. Default 35."),
      load_minutes: z.number().min(0).optional().describe("Time to load a truck, minutes. Default 5."),
      dump_minutes: z.number().min(0).optional().describe("Time to dump, minutes. Default 3."),
      dump_fee_per_load: z.number().min(0).optional().describe("Dump or tipping fee per load, dollars. Default 0."),
      hours_per_day: z.number().positive().max(24).optional().describe("Working hours per day. Default 10."),
      trucks: z.number().int().positive().optional().describe("Number of trucks on the haul. Optional; returns days with that fleet."),
    },
    run: dirtHaulingCost,
    summarize: (r) =>
      `Hauling costs about ${usd(r.total_cost)} (${usd(r.cost_per_bank_cy)} per bank CY).\n` +
      `${n(r.loose_cy)} loose CY = ${r.loads} loads; cycle ${n(r.cycle_minutes, 1)} min; ${n(r.truck_hours, 1)} truck-hours; ${usd(r.cost_per_load)} per load.\n` +
      `${n(r.days_with_one_truck, 1)} working days with one truck` + (r.days_with_trucks !== null ? `, ${n(r.days_with_trucks, 1)} days with ${r.trucks} trucks.` : ".") + notes(r.warnings),
  },
  {
    name: "dump_truck_loads",
    title: "Dump truck loads by volume or weight",
    description:
      "Calculates how many dump truck loads a quantity of material takes, checking both truck volume and legal payload weight and reporting which one limits the load. " +
      "Takes cubic yards (bank or loose), a material with loose and bank weights in lb per cubic yard (20 presets such as earth_dry_packed, clay_wet, " +
      "gravel_pit_run, sand_wet, crushed_stone, topsoil, or custom weights), truck capacity (default 12 loose CY) and payload (default 14 tons). " +
      "Returns loose cubic yards, tons, loads by volume, loads by weight and the governing load count. " +
      "Use for 'how many truckloads' or 'how many loads to move' questions about dirt, clay, sand, gravel or rock. For haul cost or schedule use dirt_hauling_cost; for cut versus fill use earthwork_balance_haul.",
    inputSchema: {
      quantity_cy: z.number().positive().describe("Quantity of material, cubic yards."),
      quantity_state: z.enum(["bank", "loose"]).optional().describe("Whether quantity_cy is bank (in place, as measured from plans) or loose (as hauled). Default bank."),
      material: enumOf(DUMP_MATERIALS).optional().describe("Material preset with loose and bank weights. Default earth_dry_packed (2,550 loose / 3,200 bank lb/CY)."),
      loose_lb_per_cy: z.number().positive().optional().describe("Loose weight, lb per cubic yard. Overrides the preset."),
      bank_lb_per_cy: z.number().positive().optional().describe("Bank weight, lb per cubic yard. Overrides the preset."),
      truck_loose_cy: z.number().positive().optional().describe("Truck capacity, loose cubic yards. Default 12."),
      payload_tons: z.number().positive().optional().describe("Legal payload, tons. Default 14."),
    },
    run: dumpTruckLoads,
    summarize: (r) =>
      `${r.loads.toLocaleString("en-US")} loads, governed by ${r.governed_by}.\n` +
      `${n(r.loose_cy)} loose CY, ${n(r.tons)} tons of ${r.assumptions.material.toLowerCase()}: ${n(r.loads_by_volume, 1)} loads by volume (${r.assumptions.truck_loose_cy} CY) and ${n(r.loads_by_weight, 1)} by weight (${r.assumptions.payload_tons} t).` + notes(r.warnings),
  },
  {
    name: "excavation_volume",
    title: "Trench or pit excavation volume",
    description:
      "Excavation volume calculator: how many cubic yards come out of a trench or a pit (basement, footing, pond, vault or tank hole) dig, from length, bottom width, depth and side slope " +
      "(horizontal per 1 vertical; 0 for vertical walls with a trench box or shoring). A trench uses a trapezoid cross-section; a pit uses the prismoidal " +
      "frustum formula with all four sides sloped. Returns bank cubic yards, loose cubic yards after swell (default 25%), truckloads, top width, and for a trench " +
      "the volume the pipe takes. Use when the user describes a dig by its dimensions and already knows the slope (or has vertical walls). To find the OSHA slope for a soil type use trench_slope_osha first; " +
      "for backfill and spoil balance use trench_backfill.",
    inputSchema: {
      shape: z.enum(["trench", "pit"]).optional().describe("trench (long, uniform cross-section) or pit (sloped on all four sides). Default trench."),
      length_ft: z.number().positive().describe("Length at the bottom, feet."),
      bottom_width_ft: z.number().positive().describe("Width at the bottom, feet."),
      depth_ft: z.number().positive().describe("Depth, feet."),
      side_slope_h_per_v: z.number().min(0).max(4).optional().describe("Side slope as horizontal feet per 1 foot vertical (OSHA Type B is 1, Type C is 1.5). Default 0 (vertical)."),
      swell_pct: z.number().min(0).max(99).optional().describe("Swell from bank to loose, percent. Default 25."),
      truck_loose_cy: z.number().positive().optional().describe("Truck capacity, loose cubic yards. Default 12."),
      pipe_od_in: z.number().min(0).optional().describe("Trench only: pipe outside diameter, inches. Returns the pipe's volume."),
    },
    run: excavationVolume,
    summarize: (r) =>
      `About ${n(r.bank_cy, 1)} bank CY of excavation (${r.assumptions.shape}), ${n(r.loose_cy, 1)} loose CY at ${r.assumptions.swell_pct}% swell, ${r.truck_loads} loads at ${r.assumptions.truck_loose_cy} CY.\n` +
      `Top width ${n(r.top_width_ft, 2)} ft` + (r.assumptions.shape === "pit" ? `, top length ${n(r.top_length_ft, 2)} ft` : "") + ` at ${r.assumptions.side_slope_h_per_v}:1 side slope.` +
      (r.pipe_volume_cy ? ` Pipe takes ${n(r.pipe_volume_cy, 1)} CY, leaving ${n(r.bank_cy_less_pipe, 1)} CY.` : "") + notes(r.warnings),
  },
  {
    name: "excavator_production",
    title: "Excavator production rate",
    description:
      "Estimates excavator digging production: bucket size in heaped cubic yards, bucket fill factor (default 90%), cycle time in seconds (default 20), " +
      "working minutes per hour (default 50) and swell (default 25%). Returns cycles per hour, loose and bank cubic yards per hour, bank cubic yards per day " +
      "and, if a quantity is given, days to dig it. Use for 'how many yards per hour can a 1.5 yard excavator dig' or 'how long will this dig take'. " +
      "It does not size trucks; for trucking use dump_truck_loads or dirt_hauling_cost.",
    inputSchema: {
      bucket_cy: z.number().positive().describe("Bucket capacity, heaped cubic yards."),
      fill_factor_pct: z.number().positive().max(130).optional().describe("Bucket fill factor, percent of heaped capacity. Default 90."),
      cycle_seconds: z.number().positive().optional().describe("Full dig-swing-dump-return cycle, seconds. Default 20."),
      working_minutes_per_hour: z.number().positive().max(60).optional().describe("Productive minutes per hour (job efficiency). Default 50."),
      swell_pct: z.number().min(0).max(99).optional().describe("Swell from bank to loose, percent. Default 25."),
      hours_per_day: z.number().positive().max(24).optional().describe("Working hours per day. Default 10."),
      quantity_bank_cy: z.number().positive().optional().describe("Quantity to dig, bank cubic yards. Optional; returns days to dig."),
    },
    run: excavatorProduction,
    summarize: (r) =>
      `About ${n(r.bank_cy_per_hour)} bank CY per hour (${n(r.loose_cy_per_hour)} loose CY/hr), ${n(r.bank_cy_per_day)} bank CY per ${r.assumptions.hours_per_day}-hour day.\n` +
      `${n(r.cycles_per_hour)} cycles per hour at ${r.assumptions.cycle_seconds} s, ${r.assumptions.fill_factor_pct}% fill, ${r.assumptions.working_minutes_per_hour} working min/hr.` +
      (r.days_to_dig !== null ? `\n${n(r.days_to_dig, 1)} working days to dig the quantity.` : "") + notes(r.warnings),
  },
  {
    name: "trench_backfill",
    title: "Trench backfill, spoil and import",
    description:
      "Trench backfill quantity calculator that balances a utility trench: excavation in bank cubic yards, embedment (select bedding) material around the pipe net of the pipe's volume, " +
      "compacted backfill above the embedment zone, bank yards of spoil needed for that backfill after shrink (default 15%), and whether there is surplus " +
      "spoil to haul off (in loose CY at default 25% swell) or a shortfall to import. Takes trench length, bottom width, depth, side slope, pipe outside diameter " +
      "and embedment zone height (default pipe OD plus 18 in). Use for sewer, water and storm trench quantities. For bedding rock only use pipe_bedding; " +
      "for a dig with no pipe use excavation_volume.",
    inputSchema: {
      length_ft: z.number().positive().describe("Trench length, feet."),
      bottom_width_ft: z.number().positive().describe("Trench bottom width, feet."),
      depth_ft: z.number().positive().describe("Trench depth, feet."),
      pipe_od_in: z.number().min(0).describe("Pipe outside diameter, inches."),
      side_slope_h_per_v: z.number().min(0).max(4).optional().describe("Side slope, horizontal per 1 vertical. Default 0 (vertical walls)."),
      embedment_height_in: z.number().min(0).optional().describe("Height of the embedment zone from trench bottom, inches. Default pipe OD + 18 (6 in below, 12 in over)."),
      shrink_pct: z.number().min(0).max(59).optional().describe("Shrink from bank to compacted backfill, percent. Default 15."),
      swell_pct: z.number().min(0).max(99).optional().describe("Swell from bank to loose for hauled spoil, percent. Default 25."),
    },
    run: trenchBackfill,
    summarize: (r) =>
      (r.status === "surplus"
        ? `Surplus spoil of about ${n(r.surplus_spoil_bank_cy)} bank CY (${n(r.surplus_spoil_loose_cy)} loose CY to haul off).`
        : `Short about ${n(r.shortfall_bank_cy)} bank CY of backfill; import needed.`) +
      `\nExcavation ${n(r.excavation_bank_cy)} bank CY; embedment material ${n(r.embedment_material_cy)} CY; backfill ${n(r.backfill_compacted_cy)} compacted CY needs ${n(r.bank_cy_needed_for_backfill)} bank CY at ${r.assumptions.shrink_pct}% shrink.` + notes(r.warnings),
  },
  {
    name: "trench_slope_osha",
    title: "OSHA trench slope by soil type",
    description:
      "Looks up the maximum allowable side slope for an excavation under OSHA 29 CFR 1926 Subpart P, Appendix B, by soil classification: " +
      "stable_rock vertical, type_a 3/4:1 (53 degrees), type_a_short_term 1/2:1 to 12 ft deep, type_b 1:1 (45 degrees), type_c 1.5:1 (34 degrees). " +
      "Returns the slope ratio and angle and the setback on each side; with a bottom width it adds the top width, and with a length the bank and loose yards, " +
      "plus the depth rules: under 5 ft, 12 ft short-term limit, over 20 ft needs an engineer. Use for 'how wide at the top', " +
      "'what slope for Type C', or trench safety planning. For an unsloped or known-slope volume use excavation_volume.",
    inputSchema: {
      soil_type: enumOf(OSHA_SOILS).describe("OSHA soil classification: stable_rock, type_a, type_a_short_term, type_b or type_c."),
      depth_ft: z.number().positive().describe("Excavation depth, feet."),
      bottom_width_ft: z.number().positive().optional().describe("Bottom width, feet. Optional; needed for top width and volume."),
      length_ft: z.number().positive().optional().describe("Trench length, feet. Optional; needed for volume."),
      swell_pct: z.number().min(0).max(99).optional().describe("Swell from bank to loose, percent. Default 25."),
    },
    run: trenchSlope,
    summarize: (r) =>
      `${r.soil}: maximum slope ${r.slope_ratio === "vertical" ? "vertical" : r.slope_ratio + " (H:V)"}, ${n(r.slope_angle_deg)} degrees from horizontal; lay back ${n(r.setback_each_side_ft, 2)} ft each side at ${r.assumptions.depth_ft} ft deep.` +
      (r.top_width_ft !== null ? `\nTop width ${n(r.top_width_ft, 2)} ft.` : "") +
      (r.bank_cy !== null ? ` Sloped excavation ${n(r.bank_cy, 1)} bank CY (${n(r.loose_cy, 1)} loose CY).` : "") + notes(r.warnings),
  },
  {
    name: "cut_fill_grid",
    title: "Cut and fill by the grid method",
    description:
      "Calculates cut and fill volumes from a grid of existing and proposed elevations (the grid or borrow-pit method): each cell's depth of cut or fill " +
      "times the cell area, summed. Takes two same-sized grids of elevations in feet (rows of numbers, up to 2,500 cells) and the cell size. Returns total cut " +
      "(bank CY), fill (compacted CY), bank yards needed for fill after shrink (default 15%), net import or export and haul yards after swell (default 25%). " +
      "Use when the user has spot elevations or a grid of grade shots. If the user already has total cut and fill quantities, use earthwork_balance_haul instead.",
    inputSchema: {
      cell_size_ft: z.number().positive().describe("Grid cell width, feet (for square cells, the cell side)."),
      cell_length_ft: z.number().positive().optional().describe("Grid cell length, feet, for rectangular cells. Defaults to cell_size_ft."),
      existing_elevations: z.array(z.array(z.number())).min(1).describe("Existing ground elevations, feet: a list of rows, each a list of numbers, one per cell."),
      proposed_elevations: z.array(z.array(z.number())).min(1).describe("Proposed (finish grade) elevations, feet, in the same rows and columns as existing_elevations."),
      shrink_pct: z.number().min(0).max(99).optional().describe("Shrink on fill, percent. Default 15."),
      swell_pct: z.number().min(0).optional().describe("Swell on export, percent. Default 25."),
    },
    run: cutFillGrid,
    summarize: (r) =>
      `Site ${r.status === "export" ? "exports" : "imports"} about ${n(r.net_bank_cy)} bank CY (${n(r.haul_cy)} ${r.haul_basis}).\n` +
      `Cut ${n(r.cut_bank_cy)} bank CY over ${r.cut_cells} cells (max ${n(r.max_cut_ft, 1)} ft); fill ${n(r.fill_compacted_cy)} compacted CY over ${r.fill_cells} cells (max ${n(r.max_fill_ft, 1)} ft) needs ${n(r.bank_cy_needed_for_fill)} bank CY at ${r.assumptions.shrink_pct}% shrink.` + notes(r.warnings),
  },
];
