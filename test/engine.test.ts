import { test } from "node:test";
import assert from "node:assert/strict";
import { balanceAndHaul, InputError } from "../src/engine.ts";

test("reddit example: 84,700 CY compacted fill at 10% shrink needs ~94,111 bank CY", () => {
  const r = balanceAndHaul({ cut_bank_cy: 50000, fill_compacted_cy: 84700, shrink_pct: 10 });
  assert.equal(r.balance.bank_cy_needed_for_fill, 94111);
  assert.equal(r.balance.status, "import");
  // remaining compacted = 84700 - 50000*0.9 = 39700; /0.9 = 44111
  assert.equal(r.balance.import_bank_cy, 44111);
});

test("matches website FAQ: 100 compacted at 15% shrink needs ~118 bank", () => {
  const r = balanceAndHaul({ cut_bank_cy: 0, fill_compacted_cy: 100 });
  assert.equal(r.balance.bank_cy_needed_for_fill, 118);
});

test("export with volume-governed loads, haul cost", () => {
  // need = 8500/0.85 = 10000; export 2000 bank; loose 2500; tandem 12 CY -> 209 loads
  // tons = 2000*2600/2000 = 2600 -> /14 = 186 loads. Volume governs.
  const r = balanceAndHaul({ cut_bank_cy: 12000, fill_compacted_cy: 8500, bank_unit_weight_lb_per_cy: 2600, round_trip_minutes: 30, load_dump_minutes: 10, truck_hourly_rate: 120, hours_per_day: 10, haul_days: 5 });
  assert.equal(r.balance.export_bank_cy, 2000);
  const leg = r.legs[0];
  assert.equal(leg.loose_cy, 2500); assert.equal(leg.loads_by_volume, 209); assert.equal(leg.loads_by_weight, 186); assert.equal(leg.governed_by, "volume");
  assert.equal(r.haul!.truck_hours, 139.3); // 209*40/60
  assert.equal(r.haul!.haul_cost, 16720);
  assert.equal(r.haul!.loads_per_truck_per_day, 15);
  assert.equal(r.haul!.trucks_needed_for_target_days, 3); // 139.33/50
});

test("weight governs for heavy material", () => {
  // 3000 lb bank, 25% swell -> 2400 lb loose; 12 CY = 14.4 t > 14 t
  const r = balanceAndHaul({ cut_bank_cy: 1000, fill_compacted_cy: 0 });
  const leg = r.legs[0];
  assert.equal(leg.tons, 1500); assert.equal(leg.loads_by_weight, 108); assert.equal(leg.loads_by_volume, 105);
  assert.equal(leg.governed_by, "weight");
});

test("miles convert to minutes, strip export leg", () => {
  const r = balanceAndHaul({ cut_bank_cy: 10000, fill_compacted_cy: 8500, strip_cy: 600, one_way_miles: 10, avg_mph: 30, truck: "end_dump" });
  assert.equal(r.balance.status, "balanced");
  assert.equal(r.legs.length, 1); assert.equal(r.legs[0].label, "Strip / topsoil exported");
  assert.equal(r.haul!.cycle_minutes, 50);
});

test("bad inputs give clear errors", () => {
  assert.throws(() => balanceAndHaul({ cut_bank_cy: -5, fill_compacted_cy: 1 }), InputError);
  assert.throws(() => balanceAndHaul({ cut_bank_cy: 5, fill_compacted_cy: 1, shrink_pct: 80 }), /shrink_pct/);
  assert.throws(() => balanceAndHaul({ cut_bank_cy: 5, fill_compacted_cy: 1, truck: "custom" }), /custom/);
});

test("fleet sizing counts only complete trips within each shift", () => {
  const job = {cut_bank_cy: 6000, fill_compacted_cy: 0, truck: "belly_dump" as const,
    one_way_miles: 12, avg_mph: 35, hours_per_day: 10, haul_days: 4};
  const h = balanceAndHaul(job).haul!;
  assert.equal(h.total_loads,360);
  assert.equal(h.loads_per_truck_per_day,11);
  assert.equal(h.trucks_needed_for_target_days,9);
  assert.equal(balanceAndHaul({...job,haul_days:4.5}).haul!.trucks_needed_for_target_days,8);
  assert.equal(balanceAndHaul({...job,haul_days:0.05}).haul!.trucks_needed_for_target_days,null);
  assert.equal(balanceAndHaul({...job,hours_per_day:0.5}).haul!.trucks_needed_for_target_days,null);
});
