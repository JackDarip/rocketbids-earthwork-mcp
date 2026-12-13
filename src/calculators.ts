// Field calculators for heavy civil and sitework estimating. Pure functions, no I/O.
// Each one reproduces the math of the matching free calculator on rocketbidsai.com/tools/
// so a number from the MCP tool and a number from the web page agree.
// Functions return full-precision numbers; the server rounds for display.

import { InputError } from "./engine.ts";

export type Warnings = string[];

// ---------- input helpers ----------

function need(name: string, v: number | undefined): number {
  if (v === undefined || v === null) throw new InputError(`${name} is required.`);
  if (!Number.isFinite(v)) throw new InputError(`${name} must be a number. Got ${v}.`);
  return v;
}
function positive(name: string, v: number | undefined, dflt?: number): number {
  const x = need(name, v ?? dflt);
  if (x <= 0) throw new InputError(`${name} must be greater than zero. Got ${x}.`);
  return x;
}
function nonNeg(name: string, v: number | undefined, dflt?: number): number {
  const x = need(name, v ?? dflt);
  if (x < 0) throw new InputError(`${name} must be zero or more. Got ${x}.`);
  return x;
}
function pctIn(name: string, v: number | undefined, dflt: number, maxExclusive: number): number {
  const x = need(name, v ?? dflt);
  if (x < 0 || x >= maxExclusive) throw new InputError(`${name} must be from 0 to below ${maxExclusive}. Got ${x}.`);
  return x;
}
function optPositive(name: string, v: number | undefined): number | undefined {
  if (v === undefined || v === null) return undefined;
  return positive(name, v);
}

// Plan area from length x width, or a given area. Square yards win over square feet,
// which win over length x width (the website uses square yards over length x width).
function planArea(i: { length_ft?: number; width_ft?: number; area_sq_ft?: number; area_sq_yd?: number }): { area_sq_ft: number; source: string } {
  if (i.area_sq_yd !== undefined && i.area_sq_yd !== null) return { area_sq_ft: positive("area_sq_yd", i.area_sq_yd) * 9, source: "area_sq_yd" };
  if (i.area_sq_ft !== undefined && i.area_sq_ft !== null) return { area_sq_ft: positive("area_sq_ft", i.area_sq_ft), source: "area_sq_ft" };
  if (i.length_ft === undefined || i.width_ft === undefined) throw new InputError("Give length_ft and width_ft, or an area (area_sq_ft or area_sq_yd).");
  return { area_sq_ft: positive("length_ft", i.length_ft) * positive("width_ft", i.width_ft), source: "length_x_width" };
}

// ---------- 1. Asphalt tonnage ----------

export interface AsphaltInput {
  length_ft?: number; width_ft?: number; area_sq_ft?: number; area_sq_yd?: number;
  thickness_in: number;
  density_lb_per_cf?: number;  // compacted HMA, default 145
  waste_pct?: number;          // default 5
  truck_tons?: number;         // default 20
  price_per_ton?: number;
}
export function asphaltTonnage(i: AsphaltInput) {
  const warnings: Warnings = [];
  const { area_sq_ft } = planArea(i);
  const thk = positive("thickness_in", i.thickness_in);
  const dens = positive("density_lb_per_cf", i.density_lb_per_cf, 145);
  const waste = pctIn("waste_pct", i.waste_pct, 5, 100);
  const truck = positive("truck_tons", i.truck_tons, 20);
  const price = i.price_per_ton === undefined ? undefined : nonNeg("price_per_ton", i.price_per_ton);
  if (dens < 130 || dens > 160) warnings.push(`Density of ${dens} lb/cu ft is outside the usual 135 to 150 range for compacted hot mix. Check the mix design.`);
  if (thk > 12) warnings.push(`A ${thk} inch mat is unusually thick. Check that thickness is in inches.`);
  const vol_cf = area_sq_ft * thk / 12;
  const net_tons = vol_cf * dens / 2000;
  const tons = net_tons * (1 + waste / 100);
  const area_sq_yd = area_sq_ft / 9;
  return {
    assumptions: { density_lb_per_cf: dens, waste_pct: waste, truck_tons: truck },
    area_sq_ft, area_sq_yd, thickness_in: thk,
    volume_cf: vol_cf, volume_cy: vol_cf / 27,
    net_tons, total_tons: tons,
    lb_per_sq_yd: area_sq_ft > 0 ? net_tons * 2000 / area_sq_yd : 0,
    truck_loads: Math.ceil(tons / truck),
    material_cost: price === undefined ? null : tons * price,
    warnings,
  };
}

// ---------- 2. Gravel / base / sand tonnage ----------

export const GRAVEL_MATERIALS = {
  aggregate_base_compacted: { label: "Aggregate base, compacted", tons_per_cy: 2.0 },
  gravel_crushed_rock_loose: { label: "Gravel or crushed rock, loose", tons_per_cy: 1.4 },
  pea_gravel: { label: "Pea gravel", tons_per_cy: 1.4 },
  sand_dry: { label: "Sand, dry", tons_per_cy: 1.35 },
} as const;
export type GravelMaterial = keyof typeof GRAVEL_MATERIALS;

export interface GravelInput {
  length_ft?: number; width_ft?: number; area_sq_ft?: number;
  depth_in: number;
  material?: GravelMaterial;   // default aggregate_base_compacted
  tons_per_cy?: number;        // overrides material
  extra_pct?: number;          // compaction and waste, default 10
  truck_tons?: number;         // default 20
  price_per_ton?: number;
}
export function gravelTonnage(i: GravelInput) {
  const warnings: Warnings = [];
  const { area_sq_ft } = planArea(i);
  const dep = positive("depth_in", i.depth_in);
  const matKey = i.material ?? "aggregate_base_compacted";
  const mat = GRAVEL_MATERIALS[matKey];
  if (!mat) throw new InputError(`Unknown material '${matKey}'. Use one of: ${Object.keys(GRAVEL_MATERIALS).join(", ")}.`);
  const tpc = positive("tons_per_cy", i.tons_per_cy, mat.tons_per_cy);
  const extra = pctIn("extra_pct", i.extra_pct, 10, 100);
  const truck = positive("truck_tons", i.truck_tons, 20);
  const price = i.price_per_ton === undefined ? undefined : nonNeg("price_per_ton", i.price_per_ton);
  if (tpc < 1 || tpc > 2.6) warnings.push(`${tpc} tons per cubic yard is outside the usual 1.1 to 2.4 range. Check it with your supplier.`);
  const cy = area_sq_ft * dep / 12 / 27;
  const net_tons = cy * tpc;
  const tons = net_tons * (1 + extra / 100);
  return {
    assumptions: { material: i.tons_per_cy !== undefined ? "custom" : mat.label, tons_per_cy: tpc, extra_pct: extra, truck_tons: truck },
    area_sq_ft, depth_in: dep,
    volume_cy: cy, net_tons, total_tons: tons,
    truck_loads: Math.ceil(tons / truck),
    material_cost: price === undefined ? null : tons * price,
    warnings,
  };
}

// ---------- 3. Dirt volume (cubic yards and tons) ----------

export const DIRT_MATERIALS = {
  fill_dirt_loose: { label: "Fill dirt, loose", tons_per_cy: 1.2 },
  topsoil_loose_dry: { label: "Topsoil, loose and dry", tons_per_cy: 1.1 },
  common_earth_in_place: { label: "Common earth in place", tons_per_cy: 1.5 },
  wet_clay: { label: "Wet clay", tons_per_cy: 1.6 },
} as const;
export type DirtMaterial = keyof typeof DIRT_MATERIALS;

export interface DirtInput {
  length_ft?: number; width_ft?: number; area_sq_ft?: number;
  depth_in: number;
  material?: DirtMaterial;     // default fill_dirt_loose
  tons_per_cy?: number;
  extra_pct?: number;          // settling, default 10
  truck_cy?: number;           // default 12
}
export function dirtVolume(i: DirtInput) {
  const warnings: Warnings = [];
  const { area_sq_ft } = planArea(i);
  const dep = positive("depth_in", i.depth_in);
  const matKey = i.material ?? "fill_dirt_loose";
  const mat = DIRT_MATERIALS[matKey];
  if (!mat) throw new InputError(`Unknown material '${matKey}'. Use one of: ${Object.keys(DIRT_MATERIALS).join(", ")}.`);
  const tpc = positive("tons_per_cy", i.tons_per_cy, mat.tons_per_cy);
  const extra = pctIn("extra_pct", i.extra_pct, 10, 100);
  const truck = positive("truck_cy", i.truck_cy, 12);
  if (dep > 120) warnings.push(`Depth of ${dep} inches is over 10 feet. Check that depth is in inches.`);
  const cf = area_sq_ft * dep / 12;
  const net_cy = cf / 27;
  const cy = net_cy * (1 + extra / 100);
  return {
    assumptions: { material: i.tons_per_cy !== undefined ? "custom" : mat.label, tons_per_cy: tpc, extra_pct: extra, truck_cy: truck },
    area_sq_ft, depth_in: dep,
    volume_cf: cf, net_cy, total_cy: cy,
    tons: cy * tpc,
    truck_loads: Math.ceil(cy / truck),
    warnings,
  };
}

// ---------- 4. Pipe bedding ----------

export interface PipeBeddingInput {
  trench_length_ft: number;
  trench_width_in: number;
  pipe_od_in: number;
  below_pipe_in?: number;      // default 6
  over_pipe_in?: number;       // default 12
  tons_per_cy?: number;        // default 1.4
  extra_pct?: number;          // waste and overdig, default 10
}
export function pipeBedding(i: PipeBeddingInput) {
  const warnings: Warnings = [];
  const L = positive("trench_length_ft", i.trench_length_ft);
  const twIn = positive("trench_width_in", i.trench_width_in);
  const odIn = positive("pipe_od_in", i.pipe_od_in);
  const below = nonNeg("below_pipe_in", i.below_pipe_in, 6);
  const over = nonNeg("over_pipe_in", i.over_pipe_in, 12);
  const tpc = positive("tons_per_cy", i.tons_per_cy, 1.4);
  const extra = pctIn("extra_pct", i.extra_pct, 10, 100);
  if (odIn >= twIn) throw new InputError(`Pipe OD (${odIn} in) must be smaller than the trench width (${twIn} in).`);
  if (twIn - odIn < 12) warnings.push(`Only ${twIn - odIn} inches of total side clearance. Many specs ask for 6 to 12 inches each side. Check the trench width.`);
  const w = twIn / 12, od = odIn / 12;
  const h = (below + odIn + over) / 12;
  const zone = w * h;
  const pipe = Math.PI * Math.pow(od / 2, 2);
  const perFt = Math.max(zone - pipe, 0);
  const net = perFt * L / 27;
  const cy = net * (1 + extra / 100);
  return {
    assumptions: { below_pipe_in: below, over_pipe_in: over, tons_per_cy: tpc, extra_pct: extra },
    zone_height_ft: h, zone_area_sq_ft_per_ft: zone, pipe_area_sq_ft_per_ft: pipe,
    bedding_cf_per_ft: perFt, net_cy: net, total_cy: cy, tons: cy * tpc,
    warnings,
  };
}

// ---------- 5. Dirt hauling cost ----------

export interface HaulCostInput {
  quantity_bank_cy: number;
  one_way_miles: number;
  truck_hourly_rate: number;
  swell_pct?: number;          // default 25
  truck_loose_cy?: number;     // default 12
  loaded_mph?: number;         // default 30
  empty_mph?: number;          // default 35
  load_minutes?: number;       // default 5
  dump_minutes?: number;       // default 3
  dump_fee_per_load?: number;  // default 0
  hours_per_day?: number;      // default 10
  trucks?: number;             // optional fleet size
}
export function dirtHaulingCost(i: HaulCostInput) {
  const warnings: Warnings = [];
  const q = positive("quantity_bank_cy", i.quantity_bank_cy);
  const mi = nonNeg("one_way_miles", i.one_way_miles);
  const rate = nonNeg("truck_hourly_rate", i.truck_hourly_rate);
  const sw = pctIn("swell_pct", i.swell_pct, 25, 100);
  const cap = positive("truck_loose_cy", i.truck_loose_cy, 12);
  const vl = positive("loaded_mph", i.loaded_mph, 30);
  const ve = positive("empty_mph", i.empty_mph, 35);
  const ld = nonNeg("load_minutes", i.load_minutes, 5);
  const dp = nonNeg("dump_minutes", i.dump_minutes, 3);
  const fee = nonNeg("dump_fee_per_load", i.dump_fee_per_load, 0);
  const h = positive("hours_per_day", i.hours_per_day, 10);
  if (h > 24) throw new InputError("hours_per_day must be 24 or less.");
  const trucks = optPositive("trucks", i.trucks);
  const cyc = ld + dp + mi / vl * 60 + mi / ve * 60;
  if (cyc <= 0) throw new InputError("Cycle time works out to zero. Add haul distance or load and dump time.");
  const lcy = q * (1 + sw / 100);
  const loads = Math.ceil(lcy / cap);
  const hrs = loads * cyc / 60;
  const cpl = rate * cyc / 60 + fee;
  const tot = cpl * loads;
  const oneTruckDays = hrs / h;
  if (cyc > h * 60) warnings.push("One round trip takes longer than the work day.");
  warnings.push("Trucking only. Loading equipment, operators and dump permits are not included unless entered as the dump fee.");
  return {
    assumptions: { swell_pct: sw, truck_loose_cy: cap, loaded_mph: vl, empty_mph: ve, load_minutes: ld, dump_minutes: dp, dump_fee_per_load: fee, hours_per_day: h },
    loose_cy: lcy, cycle_minutes: cyc, loads, truck_hours: hrs,
    cost_per_load: cpl, total_cost: tot, cost_per_bank_cy: tot / q,
    days_with_one_truck: oneTruckDays,
    trucks: trucks ?? null,
    days_with_trucks: trucks ? oneTruckDays / trucks : null,
    loads_per_truck_per_day: Math.floor(h * 60 / cyc),
    warnings,
  };
}

// ---------- 6. Dump truck loads ----------

// Loose and bank weights in lb per cubic yard, as listed on the website's material picker.
export const DUMP_MATERIALS = {
  clay_natural_bed: { label: "Clay, natural bed", loose: 2800, bank: 3400 },
  clay_dry: { label: "Clay, dry", loose: 2500, bank: 3100 },
  clay_wet: { label: "Clay, wet", loose: 2800, bank: 3500 },
  clay_gravel_dry: { label: "Clay and gravel, dry", loose: 2400, bank: 2800 },
  clay_gravel_wet: { label: "Clay and gravel, wet", loose: 2600, bank: 3100 },
  earth_dry_packed: { label: "Earth, dry packed", loose: 2550, bank: 3200 },
  earth_wet_excavated: { label: "Earth, wet excavated", loose: 2700, bank: 3400 },
  earth_loam: { label: "Earth, loam", loose: 2100, bank: 2600 },
  gravel_pit_run: { label: "Gravel, pit run", loose: 3250, bank: 3650 },
  gravel_dry: { label: "Gravel, dry", loose: 2550, bank: 2850 },
  gravel_dry_quarter_to_2in: { label: "Gravel, dry (1/4 to 2 in)", loose: 2850, bank: 3200 },
  gravel_wet_quarter_to_2in: { label: "Gravel, wet (1/4 to 2 in)", loose: 3400, bank: 3800 },
  sand_dry_loose: { label: "Sand, dry loose", loose: 2400, bank: 2700 },
  sand_damp: { label: "Sand, damp", loose: 2850, bank: 3200 },
  sand_wet: { label: "Sand, wet", loose: 3100, bank: 3500 },
  sand_clay_loose: { label: "Sand and clay, loose", loose: 2700, bank: 3400 },
  sand_gravel_dry: { label: "Sand and gravel, dry", loose: 2900, bank: 3250 },
  sand_gravel_wet: { label: "Sand and gravel, wet", loose: 3400, bank: 3750 },
  crushed_stone: { label: "Crushed stone", loose: 2700, bank: 4500 },
  topsoil: { label: "Topsoil", loose: 1600, bank: 2300 },
} as const;
export type DumpMaterial = keyof typeof DUMP_MATERIALS;

export interface DumpTruckInput {
  quantity_cy: number;
  quantity_state?: "bank" | "loose";  // default bank
  material?: DumpMaterial;            // default earth_dry_packed
  loose_lb_per_cy?: number;
  bank_lb_per_cy?: number;
  truck_loose_cy?: number;            // default 12
  payload_tons?: number;              // default 14
}
export function dumpTruckLoads(i: DumpTruckInput) {
  const warnings: Warnings = [];
  const q = positive("quantity_cy", i.quantity_cy);
  const state = i.quantity_state ?? "bank";
  if (state !== "bank" && state !== "loose") throw new InputError("quantity_state must be 'bank' or 'loose'.");
  const matKey = i.material ?? "earth_dry_packed";
  const mat = DUMP_MATERIALS[matKey];
  if (!mat) throw new InputError(`Unknown material '${matKey}'. Use one of: ${Object.keys(DUMP_MATERIALS).join(", ")}.`);
  const lw = positive("loose_lb_per_cy", i.loose_lb_per_cy, mat.loose);
  const bw = positive("bank_lb_per_cy", i.bank_lb_per_cy, mat.bank);
  const cap = positive("truck_loose_cy", i.truck_loose_cy, 12);
  const pay = positive("payload_tons", i.payload_tons, 14);
  const custom = i.loose_lb_per_cy !== undefined || i.bank_lb_per_cy !== undefined;
  const lcy = state === "bank" ? q * bw / lw : q;
  const tons = lcy * lw / 2000;
  const lv = lcy / cap, lwt = tons / pay;
  const loads = Math.ceil(Math.max(lv, lwt));
  const governed = lv >= lwt ? "volume" : "weight";
  warnings.push("Truck capacity and payload are starting values, not legal limits. Legal payload depends on axles, permits and your state's bridge formula.");
  return {
    assumptions: { material: custom ? "custom" : mat.label, quantity_state: state, loose_lb_per_cy: lw, bank_lb_per_cy: bw, truck_loose_cy: cap, payload_tons: pay },
    loose_cy: lcy, tons,
    loads_by_volume: lv, loads_by_weight: lwt, loads,
    governed_by: governed as "volume" | "weight",
    warnings,
  };
}

// ---------- 7. Trench or pit excavation ----------

export interface ExcavationInput {
  shape?: "trench" | "pit";    // default trench
  length_ft: number;
  bottom_width_ft: number;
  depth_ft: number;
  side_slope_h_per_v?: number; // default 0 (vertical walls)
  swell_pct?: number;          // default 25
  truck_loose_cy?: number;     // default 12
  pipe_od_in?: number;         // trench only
}
export function excavationVolume(i: ExcavationInput) {
  const warnings: Warnings = [];
  const shape = i.shape ?? "trench";
  if (shape !== "trench" && shape !== "pit") throw new InputError("shape must be 'trench' or 'pit'.");
  const L = positive("length_ft", i.length_ft), W = positive("bottom_width_ft", i.bottom_width_ft), D = positive("depth_ft", i.depth_ft);
  const S = nonNeg("side_slope_h_per_v", i.side_slope_h_per_v, 0);
  if (S > 4) throw new InputError("side_slope_h_per_v above 4 (4 horizontal to 1 vertical) is outside this tool's range.");
  const sw = pctIn("swell_pct", i.swell_pct, 25, 100);
  const T = positive("truck_loose_cy", i.truck_loose_cy, 12);
  const odIn = i.pipe_od_in === undefined ? 0 : nonNeg("pipe_od_in", i.pipe_od_in);
  if (shape === "pit" && odIn > 0) warnings.push("pipe_od_in only applies to trenches, so it was ignored.");
  const trench = shape === "trench";
  let cf: number;
  if (trench) cf = L * D * (W + S * D);
  else {
    const a1 = L * W, a2 = (L + 2 * S * D) * (W + 2 * S * D);
    cf = D / 3 * (a1 + a2 + Math.sqrt(a1 * a2));
  }
  const bank = cf / 27, loose = bank * (1 + sw / 100);
  const od = odIn / 12;
  const pipe = trench ? Math.PI * od * od / 4 * L / 27 : 0;
  if (trench && D >= 5 && S === 0) warnings.push("Vertical walls 5 ft or deeper need a protective system (trench box or shoring) under OSHA unless in stable rock. Use trench_slope_osha to size sloped walls.");
  return {
    assumptions: { shape, side_slope_h_per_v: S, swell_pct: sw, truck_loose_cy: T },
    bank_cy: bank, loose_cy: loose,
    truck_loads: Math.ceil(loose / T),
    top_width_ft: W + 2 * S * D,
    top_length_ft: trench ? L : L + 2 * S * D,
    pipe_volume_cy: trench ? pipe : null,
    bank_cy_less_pipe: trench ? Math.max(bank - pipe, 0) : null,
    warnings,
  };
}

// ---------- 8. Excavator production ----------

export interface ExcavatorInput {
  bucket_cy: number;
  fill_factor_pct?: number;           // default 90
  cycle_seconds?: number;             // default 20
  working_minutes_per_hour?: number;  // default 50
  swell_pct?: number;                 // default 25
  hours_per_day?: number;             // default 10
  quantity_bank_cy?: number;
}
export function excavatorProduction(i: ExcavatorInput) {
  const warnings: Warnings = [];
  const b = positive("bucket_cy", i.bucket_cy);
  const fill = positive("fill_factor_pct", i.fill_factor_pct, 90);
  if (fill > 130) throw new InputError("fill_factor_pct above 130 is not realistic.");
  const c = positive("cycle_seconds", i.cycle_seconds, 20);
  const mIn = positive("working_minutes_per_hour", i.working_minutes_per_hour, 50);
  const m = Math.min(mIn, 60);
  if (mIn > 60) warnings.push("working_minutes_per_hour was capped at 60.");
  const sw = pctIn("swell_pct", i.swell_pct, 25, 100);
  const h = positive("hours_per_day", i.hours_per_day, 10);
  if (h > 24) throw new InputError("hours_per_day must be 24 or less.");
  const q = i.quantity_bank_cy === undefined ? undefined : positive("quantity_bank_cy", i.quantity_bank_cy);
  if (c < 10) warnings.push(`A ${c} second cycle is very fast. Typical trenching cycles run 15 to 30 seconds.`);
  const cyclesPerHour = 3600 / c;
  const lcyHr = b * (fill / 100) * cyclesPerHour * m / 60;
  const bcyHr = lcyHr / (1 + sw / 100);
  const day = bcyHr * h;
  warnings.push("Digging rate only. Truck supply, swing angle, operator skill and hauling can lower real output.");
  return {
    assumptions: { fill_factor_pct: fill, cycle_seconds: c, working_minutes_per_hour: m, swell_pct: sw, hours_per_day: h },
    cycles_per_hour: cyclesPerHour,
    loose_cy_per_hour: lcyHr, bank_cy_per_hour: bcyHr, bank_cy_per_day: day,
    days_to_dig: q === undefined ? null : q / day,
    warnings,
  };
}

// ---------- 9. Trench backfill ----------

export interface TrenchBackfillInput {
  length_ft: number;
  bottom_width_ft: number;
  depth_ft: number;
  pipe_od_in: number;
  side_slope_h_per_v?: number;    // default 0
  embedment_height_in?: number;   // default pipe OD + 18 (6 below + 12 over)
  shrink_pct?: number;            // default 15
  swell_pct?: number;             // default 25
}
export function trenchBackfill(i: TrenchBackfillInput) {
  const warnings: Warnings = [];
  const L = positive("length_ft", i.length_ft), W = positive("bottom_width_ft", i.bottom_width_ft), D = positive("depth_ft", i.depth_ft);
  const S = nonNeg("side_slope_h_per_v", i.side_slope_h_per_v, 0);
  if (S > 4) throw new InputError("side_slope_h_per_v above 4 is outside this tool's range.");
  const odIn = nonNeg("pipe_od_in", i.pipe_od_in);
  const embIn = nonNeg("embedment_height_in", i.embedment_height_in, odIn + 18);
  const sh = pctIn("shrink_pct", i.shrink_pct, 15, 60);
  const sw = pctIn("swell_pct", i.swell_pct, 25, 100);
  const od = odIn / 12;
  const he = Math.min(embIn / 12, D);
  if (embIn / 12 > D) warnings.push("Embedment zone is taller than the trench, so it was limited to the trench depth.");
  if (odIn > 0 && embIn < odIn) warnings.push("Embedment zone is shorter than the pipe. Check embedment_height_in.");
  const total = D * (W + S * D), embA = he * (W + S * he), pipeA = Math.PI * od * od / 4;
  const exc = total * L / 27;
  const emb = Math.max(embA - pipeA, 0) * L / 27;
  const back = Math.max(total - embA, 0) * L / 27;
  const need = back / (1 - sh / 100);
  const spoil = exc - need;
  warnings.push("Assumes the embedment zone is imported select material and the rest is backfilled with native spoil.");
  return {
    assumptions: { side_slope_h_per_v: S, embedment_height_in: embIn, shrink_pct: sh, swell_pct: sw },
    excavation_bank_cy: exc,
    embedment_material_cy: emb,
    backfill_compacted_cy: back,
    bank_cy_needed_for_backfill: need,
    status: (spoil >= 0 ? "surplus" : "short") as "surplus" | "short",
    surplus_spoil_bank_cy: spoil >= 0 ? spoil : 0,
    shortfall_bank_cy: spoil < 0 ? -spoil : 0,
    surplus_spoil_loose_cy: spoil >= 0 ? spoil * (1 + sw / 100) : 0,
    warnings,
  };
}

// ---------- 10. Trench slope (OSHA 1926 Subpart P, Appendix B) ----------

export const OSHA_SOILS = {
  stable_rock: { label: "Stable rock", slope: 0 },
  type_a: { label: "Type A", slope: 0.75 },
  type_a_short_term: { label: "Type A, short term (open 24 hours or less)", slope: 0.5 },
  type_b: { label: "Type B", slope: 1 },
  type_c: { label: "Type C", slope: 1.5 },
} as const;
export type OshaSoil = keyof typeof OSHA_SOILS;

export interface TrenchSlopeInput {
  soil_type: OshaSoil;
  depth_ft: number;
  bottom_width_ft?: number;   // needed for top width and volume
  length_ft?: number;         // needed for volume
  swell_pct?: number;         // default 25
}
export function trenchSlope(i: TrenchSlopeInput) {
  const warnings: Warnings = [];
  const soil = OSHA_SOILS[i.soil_type];
  if (!soil) throw new InputError(`Unknown soil_type '${i.soil_type}'. Use one of: ${Object.keys(OSHA_SOILS).join(", ")}.`);
  const D = positive("depth_ft", i.depth_ft);
  const W = i.bottom_width_ft === undefined ? undefined : positive("bottom_width_ft", i.bottom_width_ft);
  const L = i.length_ft === undefined ? undefined : positive("length_ft", i.length_ft);
  const sw = pctIn("swell_pct", i.swell_pct, 25, 100);
  let s: number = soil.slope;
  if (i.soil_type === "type_a_short_term" && D > 12) { s = 0.75; warnings.push("Short-term Type A over 12 ft deep uses 3/4:1."); }
  if (D > 20) warnings.push("Over 20 ft deep: OSHA requires sloping or benching designed by a registered professional engineer.");
  if (D < 5 && i.soil_type !== "stable_rock") warnings.push("Under 5 ft: a protective system may not be required if a competent person finds no indication of a potential cave-in.");
  warnings.push("A competent person must classify the soil on site. Treat this as a planning check, not a substitute for that classification.");
  const top = W === undefined ? null : W + 2 * s * D;
  const bank = W !== undefined && L !== undefined ? L * D * (W + s * D) / 27 : null;
  const ratio = s === 0 ? "vertical" : `${Number(s.toFixed(2))}:1`;
  return {
    soil: soil.label,
    max_slope_h_per_v: s,
    slope_ratio: ratio,
    slope_angle_deg: s === 0 ? 90 : Math.atan(1 / s) * 180 / Math.PI,
    setback_each_side_ft: s * D,
    top_width_ft: top,
    bank_cy: bank,
    loose_cy: bank === null ? null : bank * (1 + sw / 100),
    assumptions: { swell_pct: sw, depth_ft: D },
    warnings,
  };
}

// ---------- 11. Cut and fill by the grid method ----------

export interface CutFillGridInput {
  cell_size_ft: number;
  cell_length_ft?: number;            // for rectangular cells; defaults to cell_size_ft
  existing_elevations: number[][];
  proposed_elevations: number[][];
  shrink_pct?: number;                // default 15
  swell_pct?: number;                 // default 25
}
export function cutFillGrid(i: CutFillGridInput) {
  const warnings: Warnings = [];
  const cw = positive("cell_size_ft", i.cell_size_ft);
  const cl = positive("cell_length_ft", i.cell_length_ft, cw);
  const sh = pctIn("shrink_pct", i.shrink_pct, 15, 100);
  const sw = nonNeg("swell_pct", i.swell_pct, 25);
  const ex = i.existing_elevations, pr = i.proposed_elevations;
  if (!Array.isArray(ex) || !Array.isArray(pr) || ex.length === 0) throw new InputError("existing_elevations and proposed_elevations must be grids (lists of rows) with at least one cell.");
  if (ex.length !== pr.length) throw new InputError(`Grids have different row counts: existing ${ex.length}, proposed ${pr.length}.`);
  let cells = 0, cut = 0, fill = 0, cutCells = 0, fillCells = 0, maxCut = 0, maxFill = 0;
  for (let r = 0; r < ex.length; r++) {
    const er = ex[r], prr = pr[r];
    if (!Array.isArray(er) || !Array.isArray(prr) || er.length !== prr.length || er.length === 0) throw new InputError(`Row ${r + 1} has a different number of cells in the two grids.`);
    for (let c = 0; c < er.length; c++) {
      const e = er[c], p = prr[c];
      if (!Number.isFinite(e) || !Number.isFinite(p)) throw new InputError(`Row ${r + 1}, column ${c + 1} is not a number.`);
      const d = e - p, v = d * cw * cl / 27;
      cells++;
      if (v > 0) { cut += v; cutCells++; maxCut = Math.max(maxCut, d); }
      else if (v < 0) { fill -= v; fillCells++; maxFill = Math.max(maxFill, -d); }
    }
  }
  if (cells > 2500) throw new InputError("Grid is limited to 2,500 cells.");
  const need = fill / (1 - sh / 100), net = cut - need;
  warnings.push("Grid method: each value is the elevation for its whole cell. Accuracy depends on cell size. Not a substitute for a surface-to-surface takeoff.");
  return {
    assumptions: { cell_width_ft: cw, cell_length_ft: cl, shrink_pct: sh, swell_pct: sw },
    cells, cut_cells: cutCells, fill_cells: fillCells,
    max_cut_ft: maxCut, max_fill_ft: maxFill,
    cut_bank_cy: cut, fill_compacted_cy: fill, bank_cy_needed_for_fill: need,
    status: (net >= 0 ? "export" : "import") as "export" | "import",
    net_bank_cy: Math.abs(net),
    haul_cy: Math.abs(net) * (net >= 0 ? 1 + sw / 100 : 1),
    haul_basis: net >= 0 ? "loose CY out" : "bank CY in",
    warnings,
  };
}
