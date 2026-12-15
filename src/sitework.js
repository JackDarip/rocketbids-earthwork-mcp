// Pure estimating functions. Dimensions in feet unless marked, tons are 2,000 lb.
// Keep intermediate quantities unrounded, especially before rounding up a load.
export class EstimateError extends Error {}
function check(ok, message) {
  if (!ok) throw new EstimateError(message);
}
const factor = pct => 1 + pct / 100;
const loads = n => Math.ceil(n - 4 * Number.EPSILON * Math.abs(n));
const pipeArea = inches => Math.PI * (inches / 24) ** 2;
const section = (width, depth, slope) => depth * (width + slope * depth);
const trenchCY = (p, depth = p.depth_ft) =>
  section(p.bottom_width_ft, depth, p.slope_h_per_v) * p.length_ft / 27;

function area(p) {
  if (p.area_sy !== undefined) {
    check(p.length_ft === undefined && p.width_ft === undefined, "Give area in square yards or dimensions, not both.");
    return p.area_sy * 9;
  }
  check(p.length_ft && p.width_ft, "Give both length and width in feet or area in square yards.");
  return p.length_ft * p.width_ft;
}

function layer(p, asphalt = false) {
  const sf = area(p);
  const cf = sf * p.depth_in / 12;
  const cy = cf / 27;
  const tons = asphalt ? cf * p.density_lb_ft3 / 2000 : cy * p.tons_per_cy;
  const order = tons * factor(p.extra_pct);
  return {
    area_sf: sf, area_sy: sf / 9, volume_cf: cf, volume_cy: cy,
    ...(asphalt ? { lb_per_sy: p.density_lb_ft3 * p.depth_in * 0.75 } :
      { order_cy: cy * factor(p.extra_pct) }),
    tons_before_extra: tons, order_tons: order,
    ...(p.tons_per_truck ? { loads_by_weight: loads(order / p.tons_per_truck) } : {}),
    ...(p.truck_loose_cy ? { loads_by_volume: loads(cy * factor(p.extra_pct) / p.truck_loose_cy) } : {}),
    ...(p.price_per_ton !== undefined ? { material_cost: order * p.price_per_ton } : {})
  };
}

function excavation(p) {
  const { length_ft: l, bottom_width_ft: w, depth_ft: d, slope_h_per_v: s } = p;
  const pit = p.shape === "pit";
  check(!pit || !p.pipe_od_in, "Pipe displacement applies only to trenches.");
  check(p.pipe_od_in / 12 <= Math.min(w, d), "Check pipe outside diameter against width and depth.");
  // Integrate rectangular horizontal slices exactly, including non-square pits.
  const spread = s * d;
  const bank = pit ? d * (w*l + spread*(w+l) + 4*spread**2/3) / 27 : trenchCY(p);
  const loose = bank * factor(p.swell_pct);
  const pipe = pipeArea(p.pipe_od_in) * l / 27;
  return { bank_cy: bank, loose_cy: loose, top_width_ft: w + 2*spread,
    top_length_ft: pit ? l + 2*spread : l, pipe_cy: pipe, void_after_pipe_cy: bank - pipe,
    ...(p.truck_loose_cy ? { loads_by_volume: loads(loose / p.truck_loose_cy) } : {}) };
}

function grid(p) {
  check(p.existing_ft.length === p.proposed_ft.length, "Supply a proposed elevation for every existing cell center.");
  let cut = 0, fill = 0;
  for (const [i, v] of p.existing_ft.entries()) {
    const yards = (v - p.proposed_ft[i]) * p.cell_size_ft ** 2 / 27;
    if (yards > 0) cut += yards;
    else fill -= yards;
  }
  const need = fill / (1 - p.shrink_pct / 100);
  const net = cut - need;
  const balanced = Math.abs(net) <= 1e-9 * Math.max(1, cut, need);
  return { cells: p.existing_ft.length, cut_bank_cy: cut, fill_compacted_cy: fill,
    bank_cy_needed_for_fill: need, direction: balanced ? "balanced" : net > 0 ? "export" : "import",
    export_bank_cy: balanced ? 0 : Math.max(0, net), import_bank_cy: balanced ? 0 : Math.max(0, -net),
    haul_loose_cy: balanced ? 0 : Math.abs(net) * factor(p.swell_pct) };
}

function bedding(p) {
  check(p.width_in >= p.pipe_od_in, "Pipe OD cannot exceed the bedding zone width.");
  const h = p.below_in + p.pipe_od_in + p.cover_in;
  const zone = h * p.width_in / 144 * p.length_ft / 27;
  const pipe = pipeArea(p.pipe_od_in) * p.length_ft / 27;
  const net = zone - pipe;
  const order = net * factor(p.extra_pct);
  return { zone_height_in: h, zone_cy: zone, pipe_cy: pipe, net_bedding_cy: net,
    net_cy_per_ft: net / p.length_ft, order_cy: order, order_tons: order * p.tons_per_cy };
}

function backfill(p) {
  const h = p.embedment_in / 12;
  check(h <= p.depth_ft, "Embedment exceeds trench depth.");
  check(p.pipe_od_in / 12 <= Math.min(p.bottom_width_ft, h), "Check pipe OD against trench bottom width and embedment height.");
  const dug = trenchCY(p), zone = trenchCY(p, h), fill = dug - zone;
  const need = fill / (1 - p.shrink_pct / 100);
  const reuse = p.native_suitable ? Math.min(dug, need) : 0;
  return { excavation_bank_cy: dug, embedment_rock_cy: zone - pipeArea(p.pipe_od_in)*p.length_ft/27,
    backfill_compacted_cy: fill, bank_cy_required: need, reused_bank_cy: reuse,
    import_bank_cy: need - reuse, spoil_bank_cy: dug - reuse, spoil_loose_cy: (dug - reuse) * factor(p.swell_pct) };
}

function slope(p) {
  check(p.depth_ft <= 20, "Outside this reference. Sloping or benching deeper than 20 ft requires a registered professional engineer under OSHA Appendix B.");
  const s = { stable_rock: 0, A: 0.75, B: 1, C: 1.5 }[p.classification];
  const bank = trenchCY({ ...p, slope_h_per_v: s });
  return { reference_h_per_v: s, angle_from_horizontal_deg: Math.atan2(1,s) * 180 / Math.PI,
    offset_each_side_ft: s * p.depth_ft, top_width_ft: p.bottom_width_ft + 2*s*p.depth_ft,
    bank_cy: bank, loose_cy: bank * factor(p.swell_pct),
    source: "https://www.osha.gov/laws-regs/regulations/standardnumber/1926/1926SubpartPAppB" };
}

function production(p) {
  const cycles = 3600 / p.cycle_seconds;
  const actual = cycles * p.working_minutes / 60;
  const loose = actual * p.bucket_cy * p.fill_pct / 100;
  const bank = loose / factor(p.swell_pct);
  return { cycles_per_running_hour: cycles, effective_cycles_per_hour: actual,
    loose_cy_per_hour: loose, bank_cy_per_hour: bank, loose_cy_per_day: loose * p.hours_per_day,
    bank_cy_per_day: bank * p.hours_per_day,
    ...(p.quantity_bank_cy !== undefined ? { working_days: p.quantity_bank_cy / (bank * p.hours_per_day) } : {}) };
}

// Approximate lb per bank and loose CY from the RocketBids truck calculator examples.
export const materials = {
  dry_packed_earth: [3200,2550], topsoil: [2300,1600], wet_sand: [3500,3100],
  dry_gravel: [3200,2850], natural_clay: [3400,2800]
};

function truck(p) {
  const preset = materials[p.material];
  const bankWeight = p.bank_lb_cy ?? preset?.[0];
  const looseWeight = p.loose_lb_cy ?? preset?.[1];
  check(looseWeight && (p.basis === "loose" || bankWeight), "Supply loose unit weight and, for bank quantities, bank unit weight, or select a material preset.");
  const pounds = p.quantity_cy * (p.basis === "bank" ? bankWeight : looseWeight);
  const loose = pounds / looseWeight;
  const v = loose / p.truck_loose_cy, w = pounds / 2000 / p.payload_tons;
  return { loose_lb_cy: looseWeight, ...(p.basis === "bank" ? { bank_lb_cy: bankWeight } : {}),
    loose_cy: loose, tons: pounds/2000, loads_by_volume: loads(v), loads_by_weight: loads(w),
    loads: loads(Math.max(v,w)), governed_by: Math.abs(v-w) < 1e-10 ? "both" : v > w ? "volume" : "weight" };
}

function haul(p) {
  const travel = 60 * p.one_way_miles * (1/p.loaded_mph + 1/p.empty_mph);
  const cycle = travel + p.load_minutes + p.dump_minutes;
  check(cycle > 0, "Supply a nonzero cycle time.");
  const loose = p.bank_cy * factor(p.swell_pct);
  const volumeLoads = loads(loose / p.truck_loose_cy);
  const count = Math.max(volumeLoads, p.minimum_loads ?? 0);
  const price = p.hourly_rate * cycle / 60 + p.dump_fee_per_load;
  return { loose_cy: loose, travel_minutes: travel, cycle_minutes: cycle,
    loads_by_volume: volumeLoads, loads: count, truck_hours: count * cycle / 60,
    truck_days: count * cycle / (60 * p.hours_per_day), cost_per_load: price,
    total_cost: count * price, cost_per_bank_cy: count * price / p.bank_cy,
    ...(p.load_minutes > 0 ? { trucks_for_continuous_loading: loads(cycle / p.load_minutes) } : {}) };
}

export const calculations = {
  excavation_volume: excavation, cut_fill_grid: grid, asphalt_tonnage: p => layer(p,true),
  gravel_tonnage: p => layer(p), dirt_volume: p => layer(p), pipe_bedding: bedding,
  trench_slope: slope, trench_backfill: backfill, excavator_production: production,
  dump_truck_loads: truck, dirt_hauling_cost: haul
};
