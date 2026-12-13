// Runs each calculator script from rocketbidsai.com (copied into test/fixtures/site/) in a small fake DOM,
// then checks that the MCP calculator gives the same displayed numbers for the same inputs:
// the page's defaults plus 200 random cases per calculator.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import {
  asphaltTonnage, gravelTonnage, dirtVolume, pipeBedding, dirtHaulingCost, dumpTruckLoads,
  excavationVolume, excavatorProduction, trenchBackfill, trenchSlope, cutFillGrid,
} from "../src/calculators.ts";

type Vals = Record<string, string | number>;
const noop = () => {};

function el(): any {
  return { textContent: "", innerHTML: "", hidden: false, dataset: {}, style: {}, addEventListener: noop, setAttribute: noop, querySelectorAll: () => [], querySelector: () => el() };
}

// Runs a page script with the given form values; returns element id -> textContent.
function runSite(page: string, formId: string, vals: Vals, grid?: { ex: number[][]; pr: number[][] }): Record<string, string> {
  const code = readFileSync(new URL(`./fixtures/site/${page}.js`, import.meta.url), "utf8");
  const els: Record<string, any> = {};
  const elements: Record<string, any> = {};
  for (const [k, v] of Object.entries(vals)) elements[k] = { ...el(), name: k, value: String(v), selectedOptions: [{ dataset: {} }] };
  const form: any = { ...el(), elements, ...elements };
  els[formId] = form;
  if (grid) {
    const tds: any[] = [];
    grid.ex.forEach((row, r) => row.forEach((e, c) => {
      const inputs = [{ value: String(e) }, { value: String(grid.pr[r][c]) }];
      tds.push({ querySelectorAll: () => inputs, querySelector: () => el() });
    }));
    els["cf-grid"] = { ...el(), querySelectorAll: (sel: string) => (sel === "td" ? tds : []) };
  }
  const document = {
    getElementById: (id: string) => (els[id] ??= el()),
    querySelectorAll: () => [],
    addEventListener: noop,
  };
  class FormData { constructor(f: any) { return Object.entries(f.elements).map(([k, e]: [string, any]) => [k, e.value]) as any; } }
  vm.runInNewContext(code, { document, window: {}, FormData, Math, Number, Object, Array, String, parseFloat, isFinite, console });
  const out: Record<string, string> = {};
  for (const [id, e] of Object.entries(els)) if (typeof e.textContent === "string" && e.textContent) out[id] = e.textContent;
  return out;
}

const fmt = (x: number, d = 0) => (Number.isFinite(x) ? x : 0).toLocaleString("en-US", { maximumFractionDigits: d, minimumFractionDigits: d });
const usd2 = (x: number) => "$" + x.toLocaleString("en-US", { maximumFractionDigits: 2, minimumFractionDigits: 2 });

// Seeded random so failures repeat.
let seed = 20261213;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const r = (lo: number, hi: number, d = 1) => Math.round((lo + rnd() * (hi - lo)) * 10 ** d) / 10 ** d;
const pick = <T,>(a: readonly T[]) => a[Math.floor(rnd() * a.length)];
const N = 200;

function check(name: string, cases: Vals[], site: (v: Vals) => Record<string, string>, ours: (v: Vals) => Record<string, string>) {
  test(`site parity: ${name} (${cases.length} cases)`, () => {
    for (const v of cases) {
      const s = site(v), o = ours(v);
      for (const [id, want] of Object.entries(o)) assert.equal(s[id], want, `${name} ${id} for ${JSON.stringify(v)}`);
    }
  });
}
const many = (dflt: Vals, gen: () => Vals) => [dflt, ...Array.from({ length: N }, gen)];

// 1. Asphalt
check("asphalt_tonnage",
  many({ sy: "", len: 250, wid: 120, thk: 3, dens: 145, waste: 5, truck: 20, price: 0 },
    () => ({ sy: rnd() < 0.3 ? r(50, 20000) : "", len: r(5, 900), wid: r(5, 400), thk: r(1, 8, 2), dens: r(135, 150), waste: r(0, 15), truck: r(10, 25), price: rnd() < 0.5 ? r(60, 140, 2) : 0 })),
  (v) => runSite("asphalt-tonnage-calculator", "calc", v),
  (v) => {
    const x = asphaltTonnage({ area_sq_yd: v.sy === "" ? undefined : +v.sy, length_ft: +v.len, width_ft: +v.wid, thickness_in: +v.thk, density_lb_per_cf: +v.dens, waste_pct: +v.waste, truck_tons: +v.truck, price_per_ton: +v.price || undefined });
    return {
      "r-tons": fmt(x.total_tons, 1), "r-area": fmt(x.area_sq_ft) + " sq ft", "r-sy": fmt(x.area_sq_yd, 1),
      "r-vol": fmt(x.volume_cf) + " cu ft (" + fmt(x.volume_cy, 1) + " cu yd)", "r-net": fmt(x.net_tons, 1),
      "r-lbsy": fmt(x.lb_per_sq_yd, 0) + " lb", "r-loads": fmt(x.truck_loads),
      "r-cost": x.material_cost !== null ? "$" + fmt(x.material_cost, 0) : "-",
    };
  });

// 2. Gravel
check("gravel_tonnage",
  many({ len: 250, wid: 120, dep: 8, tpc: 2.0, extra: 10, truck: 20, price: 0, mat: "2.0" },
    () => ({ len: r(5, 600), wid: r(3, 300), dep: r(1, 18), tpc: r(1.2, 2.2, 2), extra: r(0, 20), truck: r(10, 25), price: rnd() < 0.5 ? r(15, 60, 2) : 0, mat: "custom" })),
  (v) => runSite("gravel-tonnage-calculator", "calc", v),
  (v) => {
    const x = gravelTonnage({ length_ft: +v.len, width_ft: +v.wid, depth_in: +v.dep, tons_per_cy: +v.tpc, extra_pct: +v.extra, truck_tons: +v.truck, price_per_ton: +v.price || undefined });
    return { "r-tons": fmt(x.total_tons, 1), "r-area": fmt(x.area_sq_ft) + " sq ft", "r-cy": fmt(x.volume_cy, 1), "r-net": fmt(x.net_tons, 1), "r-loads": fmt(x.truck_loads), "r-cost": x.material_cost !== null ? "$" + fmt(x.material_cost, 0) : "-" };
  });

// 3. Dirt
check("dirt_volume",
  many({ len: 40, wid: 30, dep: 12, tpc: 1.2, extra: 10, truck: 12, mat: "1.2" },
    () => ({ len: r(2, 500), wid: r(2, 300), dep: r(1, 60), tpc: r(1, 1.7, 2), extra: r(0, 25), truck: r(5, 22), mat: "custom" })),
  (v) => runSite("dirt-calculator", "calc", v),
  (v) => {
    const x = dirtVolume({ length_ft: +v.len, width_ft: +v.wid, depth_in: +v.dep, tons_per_cy: +v.tpc, extra_pct: +v.extra, truck_cy: +v.truck });
    return { "r-cy": fmt(x.total_cy, 1), "r-cf": fmt(x.volume_cf), "r-net": fmt(x.net_cy, 1), "r-tons": fmt(x.tons, 1), "r-loads": fmt(x.truck_loads) };
  });

// 4. Pipe bedding
check("pipe_bedding",
  many({ len: 450, tw: 30, od: 8.4, below: 6, over: 12, tpc: 1.4, extra: 10 },
    () => { const od = r(2, 48); return { len: r(10, 2000), tw: r(od + 4, od + 40), od, below: r(0, 12), over: r(0, 24), tpc: r(1.2, 1.6, 2), extra: r(0, 20) }; }),
  (v) => runSite("pipe-bedding-calculator", "calc", v),
  (v) => {
    const x = pipeBedding({ trench_length_ft: +v.len, trench_width_in: +v.tw, pipe_od_in: +v.od, below_pipe_in: +v.below, over_pipe_in: +v.over, tons_per_cy: +v.tpc, extra_pct: +v.extra });
    return { "r-cy": fmt(x.total_cy, 1), "r-h": fmt(x.zone_height_ft, 2) + " ft", "r-zone": fmt(x.zone_area_sq_ft_per_ft, 2) + " sq ft per ft", "r-pipe": fmt(x.pipe_area_sq_ft_per_ft, 3) + " sq ft per ft", "r-pf": fmt(x.bedding_cf_per_ft, 2) + " cu ft", "r-tons": fmt(x.tons, 1) };
  });

// 5. Hauling cost
check("dirt_hauling_cost",
  many({ qty: 3000, swell: 25, cap: 12, miles: 8, mphl: 30, mphe: 35, load: 5, dump: 3, rate: 120, fee: 0, hours: 10 },
    () => ({ qty: r(50, 50000, 0), swell: r(5, 45), cap: r(8, 22), miles: r(0.5, 40), mphl: r(15, 50), mphe: r(20, 55), load: r(1, 12), dump: r(1, 8), rate: r(80, 180, 2), fee: rnd() < 0.5 ? r(5, 80, 2) : 0, hours: r(6, 12) })),
  (v) => runSite("dirt-hauling-cost-calculator", "hc-calc", v),
  (v) => {
    const x = dirtHaulingCost({ quantity_bank_cy: +v.qty, swell_pct: +v.swell, truck_loose_cy: +v.cap, one_way_miles: +v.miles, loaded_mph: +v.mphl, empty_mph: +v.mphe, load_minutes: +v.load, dump_minutes: +v.dump, truck_hourly_rate: +v.rate, dump_fee_per_load: +v.fee, hours_per_day: +v.hours });
    return { "hc-cyc": fmt(x.cycle_minutes, 1) + " min", "hc-loads": x.loads.toLocaleString("en-US"), "hc-hrs": fmt(x.truck_hours, 1), "hc-cpl": usd2(x.cost_per_load), "hc-tot": usd2(x.total_cost), "hc-cpy": usd2(x.cost_per_bank_cy), "hc-days": fmt(x.days_with_one_truck, 1) };
  });

// 6. Dump truck loads (custom weights plus every preset)
const dumpPresets = Object.entries((await import("../src/calculators.ts")).DUMP_MATERIALS);
check("dump_truck_loads",
  many({ qty: 1000, lw: 2550, bw: 3200, cap: 12, pay: 14, state: "bank", mat: "earth" },
    () => { const [, m] = pick(dumpPresets); return { qty: r(5, 20000), lw: m.loose, bw: m.bank, cap: r(8, 22), pay: r(10, 26), state: pick(["bank", "loose"] as const), mat: "x" }; }),
  (v) => runSite("dump-truck-load-calculator", "dt-calc", v),
  (v) => {
    const x = dumpTruckLoads({ quantity_cy: +v.qty, quantity_state: v.state as "bank" | "loose", loose_lb_per_cy: +v.lw, bank_lb_per_cy: +v.bw, truck_loose_cy: +v.cap, payload_tons: +v.pay });
    return { "dt-lcy": fmt(x.loose_cy, 1), "dt-tons": fmt(x.tons, 1), "dt-lv": fmt(x.loads_by_volume, 1), "dt-lw": fmt(x.loads_by_weight, 1), "dt-loads": x.loads.toLocaleString("en-US"), "dt-lim": x.governed_by === "volume" ? "Volume (truck fills first)" : "Weight (payload first)" };
  });

// 7. Excavation
check("excavation_volume",
  many({ shape: "trench", len: 450, wid: 3, dep: 8, slope: 0.75, swell: 25, truck: 12, pod: 8 },
    () => ({ shape: pick(["trench", "pit"] as const), len: r(5, 1500), wid: r(1.5, 60), dep: r(1, 25), slope: pick([0.5, 0.75, 1, 1.5, r(0.1, 3, 2)]), swell: r(5, 45), truck: r(8, 22), pod: r(1, 60) })),
  (v) => runSite("excavation-calculator", "xcalc", v),
  (v) => {
    const x = excavationVolume({ shape: v.shape as "trench" | "pit", length_ft: +v.len, bottom_width_ft: +v.wid, depth_ft: +v.dep, side_slope_h_per_v: +v.slope, swell_pct: +v.swell, truck_loose_cy: +v.truck, pipe_od_in: v.shape === "trench" ? +v.pod : undefined });
    const o: Record<string, string> = { "x-bank": fmt(x.bank_cy, 1), "x-loose": fmt(x.loose_cy, 1) + " CY", "x-trucks": x.truck_loads.toLocaleString("en-US"), "x-top": fmt(x.top_width_ft, 2) + " ft" };
    if (v.shape === "trench") { o["x-pipe"] = fmt(x.pipe_volume_cy!, 1) + " CY"; o["x-back"] = fmt(x.bank_cy_less_pipe!, 1) + " CY"; }
    return o;
  });

// 8. Excavator production
check("excavator_production",
  many({ bucket: 1.5, fill: 90, cycle: 20, mins: 50, swell: 25, hours: 10, qty: 5000 },
    () => ({ bucket: r(0.25, 6, 2), fill: r(60, 110), cycle: r(12, 40), mins: r(35, 60), swell: r(5, 45), hours: r(6, 12), qty: r(100, 80000, 0) })),
  (v) => runSite("excavator-production-calculator", "ep-calc", v),
  (v) => {
    const x = excavatorProduction({ bucket_cy: +v.bucket, fill_factor_pct: +v.fill, cycle_seconds: +v.cycle, working_minutes_per_hour: +v.mins, swell_pct: +v.swell, hours_per_day: +v.hours, quantity_bank_cy: +v.qty });
    return { "ep-cyc": fmt(x.cycles_per_hour, 0), "ep-lcy": fmt(x.loose_cy_per_hour, 1), "ep-bcy": fmt(x.bank_cy_per_hour, 1), "ep-day": fmt(x.bank_cy_per_day, 0), "ep-days": fmt(x.days_to_dig!, 1) };
  });

// 9. Trench backfill
check("trench_backfill",
  many({ len: 300, wid: 3, dep: 8, slope: 0, od: 14, emb: 32, shrink: 15, swell: 25 },
    () => { const od = r(2, 36); return { len: r(10, 2000), wid: r(1.5, 8), dep: r(2, 20), slope: rnd() < 0.4 ? 0 : r(0.25, 1.5, 2), od, emb: r(od, od + 30), shrink: r(0, 30), swell: r(5, 45) }; }),
  (v) => runSite("trench-backfill-calculator", "tb-calc", v),
  (v) => {
    const x = trenchBackfill({ length_ft: +v.len, bottom_width_ft: +v.wid, depth_ft: +v.dep, side_slope_h_per_v: +v.slope, pipe_od_in: +v.od, embedment_height_in: +v.emb, shrink_pct: +v.shrink, swell_pct: +v.swell });
    return {
      "tb-exc": fmt(x.excavation_bank_cy, 1) + " bank CY", "tb-emb": fmt(x.embedment_material_cy, 1) + " CY", "tb-back": fmt(x.backfill_compacted_cy, 1), "tb-need": fmt(x.bank_cy_needed_for_backfill, 1) + " bank CY",
      "tb-spoil": x.status === "surplus" ? fmt(x.surplus_spoil_bank_cy, 1) + " bank CY" : "short " + fmt(x.shortfall_bank_cy, 1) + " bank CY",
      "tb-haul": x.status === "surplus" ? fmt(x.surplus_spoil_loose_cy, 1) + " loose CY" : "import needed",
    };
  });

// 10. Trench slope
const soilMap = { rock: "stable_rock", A: "type_a", Ast: "type_a_short_term", B: "type_b", C: "type_c" } as const;
check("trench_slope_osha",
  many({ soil: "B", dep: 8, wid: 3, len: 200, swell: 25 },
    () => ({ soil: pick(Object.keys(soilMap)), dep: r(1, 25), wid: r(1.5, 12), len: r(10, 1500), swell: r(5, 45) })),
  (v) => runSite("trench-slope-calculator", "ts-calc", v),
  (v) => {
    const x = trenchSlope({ soil_type: soilMap[v.soil as keyof typeof soilMap], depth_ft: +v.dep, bottom_width_ft: +v.wid, length_ft: +v.len, swell_pct: +v.swell });
    const s = x.max_slope_h_per_v;
    return {
      "ts-slope": s === 0 ? "Vertical" : fmt(s, 2).replace(/\.?0+$/, "") + ":1",
      "ts-ang": s === 0 ? "90°" : fmt(x.slope_angle_deg, 0) + "°",
      "ts-back": fmt(x.setback_each_side_ft, 2) + " ft", "ts-top": fmt(x.top_width_ft!, 2) + " ft",
      "ts-bank": fmt(x.bank_cy!, 1) + " CY", "ts-loose": fmt(x.loose_cy!, 1) + " CY",
    };
  });

// 11. Cut and fill grid (square cells, as on the page)
function gridCase(R: number, C: number, sample: boolean) {
  const ex: number[][] = [], pr: number[][] = [];
  for (let i = 0; i < R; i++) {
    ex.push([]); pr.push([]);
    for (let j = 0; j < C; j++) {
      if (sample) { ex[i].push(+(101.4 - 0.9 * i + 0.3 * j).toFixed(1)); pr[i].push(+(100.8 + 0.2 * i - 0.1 * j).toFixed(1)); }
      else { ex[i].push(r(90, 110, 2)); pr[i].push(r(90, 110, 2)); }
    }
  }
  return { ex, pr };
}
test(`site parity: cut_fill_grid (${N + 1} cases)`, () => {
  const cases = [{ cell: 50, shrink: 15, swell: 25, g: gridCase(3, 4, true) }, ...Array.from({ length: N }, () => ({ cell: r(5, 100), shrink: r(0, 30), swell: r(0, 45), g: gridCase(1 + Math.floor(rnd() * 8), 1 + Math.floor(rnd() * 8), false) }))];
  for (const c of cases) {
    const s = runSite("cut-and-fill-calculator", "cfcalc", { cell: c.cell, shrink: c.shrink, swell: c.swell, rows: c.g.ex.length, cols: c.g.ex[0].length }, c.g);
    const x = cutFillGrid({ cell_size_ft: c.cell, existing_elevations: c.g.ex, proposed_elevations: c.g.pr, shrink_pct: c.shrink, swell_pct: c.swell });
    const f0 = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 0 });
    const exp = x.status === "export";
    assert.equal(s["cf-cut"], f0(x.cut_bank_cy) + " CY");
    assert.equal(s["cf-fill"], f0(x.fill_compacted_cy) + " CY");
    assert.equal(s["cf-need"], f0(x.bank_cy_needed_for_fill) + " CY");
    assert.equal(s["cf-net"], f0(x.net_bank_cy));
    assert.equal(s["cf-netl"], exp ? "bank CY to export" : "bank CY to import");
    assert.equal(s["cf-haul"], f0(x.haul_cy) + " CY" + (exp ? " out" : " in (bank)"));
  }
});
