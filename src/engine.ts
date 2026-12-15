// Earthwork balance + haul engine. Pure functions, no I/O.
// Shared by the MCP server and (later) the rocketbidsai.com calculator.
// Conventions match rocketbidsai.com/tools/cut-and-fill-calculator:
//   bank CY needed for fill = compacted fill / (1 - shrink)
//   hauled (loose) CY = bank CY * (1 + swell)

export type TruckPreset = "tandem_dump" | "end_dump" | "belly_dump" | "custom";

// Editable starting assumptions, not legal limits. Legal payload depends on
// axle configuration, permits and state bridge formula. Users should override.
export const TRUCK_PRESETS: Record<Exclude<TruckPreset, "custom">, { label: string; loose_cy: number; payload_tons: number }> = {
  tandem_dump: { label: "Tandem-axle dump (10-wheeler)", loose_cy: 12, payload_tons: 14 },
  end_dump: { label: "Semi end dump", loose_cy: 20, payload_tons: 24 },
  belly_dump: { label: "Belly (bottom) dump", loose_cy: 22, payload_tons: 25 },
};

export interface BalanceHaulInput {
  cut_bank_cy: number;
  fill_compacted_cy: number;
  strip_cy?: number;            // topsoil/unsuitable stripped, bank CY
  strip_export?: boolean;       // true = haul off site (default), false = stockpile on site
  shrink_pct?: number;          // native material, default 15
  swell_pct?: number;           // native material, default 25
  import_shrink_pct?: number;   // borrow material, defaults to shrink_pct
  import_swell_pct?: number;    // borrow material, defaults to swell_pct
  bank_unit_weight_lb_per_cy?: number; // default 3000 (common earth, assumption)
  truck?: TruckPreset;          // default tandem_dump
  truck_loose_cy?: number;      // override / custom
  truck_payload_tons?: number;  // override / custom
  round_trip_minutes?: number;  // travel only; or give one_way_miles + avg_mph
  one_way_miles?: number;
  avg_mph?: number;             // default 30
  load_dump_minutes?: number;   // load + dump + wait per cycle, default 10
  truck_hourly_rate?: number;   // $/truck-hour, optional
  hours_per_day?: number;       // default 10
  haul_days?: number;           // optional target duration
}

export interface HaulLeg {
  label: string;
  direction: "export" | "import";
  bank_cy: number;
  loose_cy: number;
  tons: number;
  loads_by_volume: number;
  loads_by_weight: number;
  loads: number;
  governed_by: "volume" | "weight";
}

export interface BalanceHaulResult {
  assumptions: Record<string, number | string | boolean>;
  balance: {
    cut_bank_cy: number;
    fill_compacted_cy: number;
    bank_cy_needed_for_fill: number;
    status: "export" | "import" | "balanced";
    net_bank_cy: number; // positive export, negative import (native-equivalent)
    import_bank_cy: number;
    export_bank_cy: number;
  };
  legs: HaulLeg[];
  haul: null | {
    cycle_minutes: number;
    total_loads: number;
    truck_hours: number;
    loads_per_truck_per_day: number;
    trucks_needed_for_target_days: number | null;
    haul_cost: number | null;
    cost_per_bank_cy_hauled: number | null;
  };
  warnings: string[];
}

export class InputError extends Error {}

const r1 = (x: number) => Math.round(x * 10) / 10;
const r0 = (x: number) => Math.round(x);
const r2 = (x: number) => Math.round(x * 100) / 100;

function pct(name: string, v: number | undefined, dflt: number, max: number): number {
  const x = v ?? dflt;
  if (!Number.isFinite(x) || x < 0 || x >= max) throw new InputError(`${name} must be between 0 and ${max - 0.01}. Got ${v}.`);
  return x;
}
function nonneg(name: string, v: number | undefined, dflt?: number): number {
  const x = v ?? dflt;
  if (x === undefined) throw new InputError(`${name} is required.`);
  if (!Number.isFinite(x) || x < 0) throw new InputError(`${name} must be zero or more. Got ${v}.`);
  return x;
}

export function balanceAndHaul(inp: BalanceHaulInput): BalanceHaulResult {
  const warnings: string[] = [];
  const cut = nonneg("cut_bank_cy", inp.cut_bank_cy);
  const fill = nonneg("fill_compacted_cy", inp.fill_compacted_cy);
  const strip = nonneg("strip_cy", inp.strip_cy, 0);
  const stripExport = inp.strip_export ?? true;
  const shrink = pct("shrink_pct", inp.shrink_pct, 15, 60);
  const swell = pct("swell_pct", inp.swell_pct, 25, 100);
  const impShrink = pct("import_shrink_pct", inp.import_shrink_pct, shrink, 60);
  const impSwell = pct("import_swell_pct", inp.import_swell_pct, swell, 100);
  const unitWt = nonneg("bank_unit_weight_lb_per_cy", inp.bank_unit_weight_lb_per_cy, 3000);
  if (unitWt < 1500 || unitWt > 4500) warnings.push(`Bank unit weight of ${unitWt} lb/CY is outside the usual 1,500-4,500 range. Check it.`);

  const preset = inp.truck ?? "tandem_dump";
  let truckCy: number, payload: number, truckLabel: string;
  if (preset === "custom") {
    if (!inp.truck_loose_cy || !inp.truck_payload_tons) throw new InputError("truck 'custom' needs truck_loose_cy and truck_payload_tons.");
    truckCy = nonneg("truck_loose_cy", inp.truck_loose_cy);
    payload = nonneg("truck_payload_tons", inp.truck_payload_tons);
    truckLabel = "Custom truck";
  } else {
    const p = TRUCK_PRESETS[preset];
    if (!p) throw new InputError(`Unknown truck '${preset}'. Use tandem_dump, end_dump, belly_dump or custom.`);
    truckCy = inp.truck_loose_cy ?? p.loose_cy;
    payload = inp.truck_payload_tons ?? p.payload_tons;
    truckLabel = p.label;
  }
  if (truckCy <= 0 || payload <= 0) throw new InputError("Truck capacity and payload must be greater than zero.");

  // Balance (native-equivalent bank yards)
  const needBank = fill / (1 - shrink / 100);
  const net = cut - needBank;
  const tol = Math.max(1, 0.01 * Math.max(cut, needBank));
  let status: "export" | "import" | "balanced" = Math.abs(net) <= tol ? "balanced" : net > 0 ? "export" : "import";

  let exportBank = 0, importBank = 0;
  if (status === "export") exportBank = net;
  if (status === "import") {
    // Compacted fill still needed after all native cut is placed
    const fillFromCut = cut * (1 - shrink / 100);
    const remaining = Math.max(0, fill - fillFromCut);
    importBank = remaining / (1 - impShrink / 100);
  }

  const legs: HaulLeg[] = [];
  const looseWtTonsPerCy = (bankWt: number, sw: number) => bankWt / (1 + sw / 100) / 2000;
  const mkLeg = (label: string, direction: "export" | "import", bank: number, sw: number): HaulLeg => {
    const loose = bank * (1 + sw / 100);
    const tons = bank * unitWt / 2000;
    const byVol = Math.ceil(loose / truckCy);
    const byWt = Math.ceil(tons / payload);
    return { label, direction, bank_cy: r0(bank), loose_cy: r0(loose), tons: r0(tons), loads_by_volume: byVol, loads_by_weight: byWt, loads: Math.max(byVol, byWt), governed_by: byWt > byVol ? "weight" : "volume" };
  };
  if (exportBank > 0) legs.push(mkLeg("Excess cut exported", "export", exportBank, swell));
  if (importBank > 0) legs.push(mkLeg("Borrow imported", "import", importBank, impSwell));
  if (strip > 0 && stripExport) legs.push(mkLeg("Strip / topsoil exported", "export", strip, swell));
  if (strip > 0 && !stripExport) warnings.push("Strip is stockpiled on site, so it is not in the haul. Make sure it is not also counted in cut.");

  if (looseWtTonsPerCy(unitWt, swell) * truckCy > payload) {
    warnings.push(`A full ${truckCy} CY load weighs about ${r1(looseWtTonsPerCy(unitWt, swell) * truckCy)} tons, over the ${payload}-ton payload. Weight governs the load count.`);
  }
  if (shrink > 35) warnings.push(`Shrink of ${shrink}% is high for most soils. Confirm with the geotech report.`);

  let haul: BalanceHaulResult["haul"] = null;
  const totalLoads = legs.reduce((s, l) => s + l.loads, 0);
  let travel: number | undefined = inp.round_trip_minutes;
  if (travel === undefined && inp.one_way_miles !== undefined) {
    const mph = nonneg("avg_mph", inp.avg_mph, 30);
    if (mph <= 0) throw new InputError("avg_mph must be greater than zero.");
    travel = (2 * nonneg("one_way_miles", inp.one_way_miles) / mph) * 60;
  }
  if (travel !== undefined) {
    travel = nonneg("round_trip_minutes", travel);
    const ld = nonneg("load_dump_minutes", inp.load_dump_minutes, 10);
    const cycle = travel + ld;
    if (cycle <= 0) throw new InputError("Cycle time must be greater than zero.");
    const hpd = nonneg("hours_per_day", inp.hours_per_day, 10);
    if (hpd <= 0 || hpd > 24) throw new InputError("hours_per_day must be between 0 and 24.");
    const truckHours = totalLoads * cycle / 60;
    const perTruckDay = Math.floor(hpd * 60 / cycle);
    const days = inp.haul_days;
    let trucksNeeded: number | null = null;
    if (days !== undefined) {
      if (!(days > 0)) throw new InputError("haul_days must be greater than zero.");
      // Only completed cycles count. A fractional final shift has its own cutoff.
      const fullDays = Math.floor(days);
      const cycles = (minutes: number) => {
        const n = minutes / cycle;
        return Math.floor(n + Math.min(1e-8, 8 * Number.EPSILON * n));
      };
      const capacity = fullDays * perTruckDay + cycles(hpd * 60 * (days - fullDays));
      if (!totalLoads) trucksNeeded = 0;
      else if (capacity > 0) trucksNeeded = Math.ceil(totalLoads / capacity);
      else if (perTruckDay > 0) warnings.push("The requested duration is shorter than a single haul cycle. Extend the working time.");
      if (totalLoads > 0 && capacity > 0) warnings.push("Fleet size counts complete trips per shift and assumes no additional queue or loader delays.");
    }
    const rate = inp.truck_hourly_rate;
    if (rate !== undefined && (!Number.isFinite(rate) || rate < 0)) throw new InputError("truck_hourly_rate must be zero or more.");
    const cost = rate !== undefined ? truckHours * rate : null;
    const bankHauled = legs.reduce((s, l) => s + l.bank_cy, 0);
    haul = {
      cycle_minutes: r1(cycle),
      total_loads: totalLoads,
      truck_hours: r1(truckHours),
      loads_per_truck_per_day: perTruckDay,
      trucks_needed_for_target_days: trucksNeeded,
      haul_cost: cost === null ? null : r0(cost),
      cost_per_bank_cy_hauled: cost === null || bankHauled === 0 ? null : r2(cost / bankHauled),
    };
    if (perTruckDay === 0) warnings.push("Cycle time is longer than the work day, so no truck finishes a full cycle in a day.");
  } else if (totalLoads > 0) {
    warnings.push("Add round_trip_minutes (or one_way_miles) to get truck-hours and haul cost.");
  }
  warnings.push("Planning estimate only. Moving cut to fill inside the site (dozer/scraper work) is not priced here.");

  return {
    assumptions: {
      shrink_pct: shrink, swell_pct: swell, import_shrink_pct: impShrink, import_swell_pct: impSwell,
      bank_unit_weight_lb_per_cy: unitWt, truck: truckLabel, truck_loose_cy: truckCy, truck_payload_tons: payload,
      strip_export: stripExport,
    },
    balance: {
      cut_bank_cy: r0(cut), fill_compacted_cy: r0(fill), bank_cy_needed_for_fill: r0(needBank),
      status, net_bank_cy: r0(net), import_bank_cy: r0(importBank), export_bank_cy: r0(exportBank),
    },
    legs, haul, warnings,
  };
}
