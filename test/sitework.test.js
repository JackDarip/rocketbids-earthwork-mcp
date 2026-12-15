import { test } from "node:test";
import assert from "node:assert/strict";
import { z } from "zod";
import { catalog } from "../src/sitework-tools.js";
import { calculations } from "../src/sitework.js";

function run(name, inputs) {
  return calculations[name](z.object(catalog[name].fields).parse(inputs));
}
const near = (a,b) => assert.ok(Math.abs(a-b)<0.0001, a+" vs "+b);

test("Pit sloped on all four sides and trench with vertical ends", () => {
  const input = {length_ft:10,bottom_width_ft:10,depth_ft:4,slope_h_per_v:1};
  near(run("excavation_volume",{...input,shape:"pit"}).bank_cy,29.82716);
  near(run("excavation_volume",{...input,shape:"trench"}).bank_cy,560/27);
  assert.throws(()=>run("excavation_volume",{...input,shape:"pit",pipe_od_in:6}));
});
test("Grid keeps cut and compacted fill separate", () => {
  const grid = {cell_size_ft:9,existing_ft:[102,99],proposed_ft:[100,100],shrink_pct:25};
  const r = run("cut_fill_grid",grid);
  assert.equal(r.cut_bank_cy,6);
  assert.equal(r.fill_compacted_cy,3);
  assert.equal(r.export_bank_cy,2);
  near(r.haul_loose_cy,2.5);
  assert.throws(()=>run("cut_fill_grid",{...grid,proposed_ft:[1]}));
  assert.throws(()=>run("cut_fill_grid",{...grid,shrink_pct:100}));
});
test("Hot mix uses density rather than the rounded 110 rule", () => {
  const r = run("asphalt_tonnage",{area_sy:800,depth_in:3,extra_pct:10,price_per_ton:100,tons_per_truck:20});
  near(r.tons_before_extra,130.5);
  near(r.material_cost,14355);
  assert.equal(r.loads_by_weight,8);
  assert.throws(()=>run("asphalt_tonnage",{area_sy:800,depth_in:3,length_ft:10}));
});
test("Rock uses compacted density and optional cost",()=>{
  const r = run("gravel_tonnage",{length_ft:90,width_ft:12,depth_in:6,price_per_ton:20});
  near(r.volume_cy,20);
  near(r.order_tons,40);
  near(r.material_cost,800);
});
test("Dirt before and after settling",()=>{
  const r = run("dirt_volume",{length_ft:40,width_ft:30,depth_in:12,extra_pct:10,truck_loose_cy:12});
  near(r.order_cy,48.88889);
  assert.equal(r.loads_by_volume,5);
});
test("Bedding subtracts pipe before adding waste",()=>{
  const p = {length_ft:450,width_in:30,pipe_od_in:8.4,below_in:6,cover_in:12,extra_pct:10};
  const r = run("pipe_bedding",p);
  near(r.net_bedding_cy,85.25258);
  near(r.order_cy,93.77784);
  assert.throws(()=>run("pipe_bedding",{...p,width_in:6}));
});
test("Simple slope reference has no assumed soil class or deep excavation designs",()=>{
  const p = {length_ft:300,bottom_width_ft:3,depth_ft:8};
  assert.throws(()=>run("trench_slope",p));
  for(const [classification,top] of [["stable_rock",3],["A",15],["B",19],["C",27]]) {
    assert.equal(run("trench_slope",{...p,classification}).top_width_ft,top);
  }
  assert.throws(()=>run("trench_slope",{...p,classification:"C",depth_ft:21}));
});
test("Trench backfill balances with unsuitable native and suitable native",()=>{
  const p = {length_ft:300,bottom_width_ft:3,depth_ft:8,slope_h_per_v:0,pipe_od_in:14,embedment_in:32};
  const r = run("trench_backfill",p);
  near(r.backfill_compacted_cy,177.77778);
  near(r.spoil_bank_cy+r.reused_bank_cy,r.excavation_bank_cy);
  const u = run("trench_backfill",{...p,native_suitable:false});
  near(u.import_bank_cy,r.bank_cy_required);
  near(u.spoil_bank_cy,r.excavation_bank_cy);
  assert.throws(()=>run("trench_backfill",{...p,embedment_in:120}));
});
test("Production accounts for working minutes once",()=>{
  const p = {bucket_cy:1.5,fill_pct:90,cycle_seconds:20,working_minutes:50,quantity_bank_cy:5000};
  const r = run("excavator_production",p);
  near(r.bank_cy_per_hour,162);
  near(r.working_days,5000/1620);
  assert.throws(()=>run("excavator_production",{...p,cycle_seconds:0}));
});
test("Truck limit changes with material and volume basis",()=>{
  const p = {quantity_cy:1000,basis:"bank",truck_loose_cy:12,payload_tons:14};
  const r = run("dump_truck_loads",{...p,material:"dry_packed_earth"});
  assert.equal(r.loads,115);
  assert.equal(r.governed_by,"weight");
  assert.equal(run("dump_truck_loads",{...p,material:"topsoil"}).loads,120);
  assert.equal(run("dump_truck_loads",{...p,basis:"loose",loose_lb_cy:1600}).loads,84);
  assert.throws(()=>run("dump_truck_loads",p));
});
test("Haul cost includes both speeds, rounding, payload minimum and fees",()=>{
  const p = {bank_cy:3000,truck_loose_cy:12,one_way_miles:8,loaded_mph:30,empty_mph:35,load_minutes:5,dump_minutes:3,hourly_rate:120};
  const r = run("dirt_hauling_cost",p);
  assert.equal(r.loads,313);
  near(r.total_cost,23609.14286);
  const heavy = run("dirt_hauling_cost",{...p,minimum_loads:340,dump_fee_per_load:25});
  near(heavy.total_cost,340*(r.cost_per_load+25));
});

test("A rectangular pit integrates changing width and length", () => {
  near(run("excavation_volume",{shape:"pit",length_ft:20,bottom_width_ft:10,depth_ft:3,slope_h_per_v:1}).bank_cy,906/27);
});
test("Grid import, exact balance and input limits", () => {
  const grid = {cell_size_ft:9,existing_ft:[102,99],proposed_ft:[100,100]};
  assert.equal(run("cut_fill_grid",{...grid,shrink_pct:50}).direction,"balanced");
  near(run("cut_fill_grid",{...grid,shrink_pct:60}).import_bank_cy,1.5);
  assert.throws(()=>run("cut_fill_grid",{...grid,existing_ft:[NaN,10]}));
  assert.throws(()=>run("cut_fill_grid",{...grid,existing_ft:Array(2501).fill(10)}));
});
test("Layered paving keeps separate densities, waste and prices", () => {
  const base = run("gravel_tonnage",{area_sy:800,depth_in:6,tons_per_cy:2,price_per_ton:30});
  const mix = run("asphalt_tonnage",{area_sy:800,depth_in:3,density_lb_ft3:145,price_per_ton:100});
  near(base.order_tons,800/3);
  near(mix.order_tons,130.5);
  near(base.material_cost + mix.material_cost,21050);
  assert.throws(()=>run("asphalt_tonnage",{depth_in:3}));
  assert.throws(()=>run("asphalt_tonnage",{area_sy:800,depth_in:3,price_per_ton:-1}));
});
test("Sloped trench reconciles excavation, embedment, bedding and spoil", () => {
  const trench={length_ft:300,bottom_width_ft:3,depth_ft:8,slope_h_per_v:1};
  const cut=run("excavation_volume",{...trench,shape:"trench"});
  const fill=run("trench_backfill",{...trench,pipe_od_in:12,embedment_in:24});
  const rock=run("pipe_bedding",{length_ft:300,width_in:60,pipe_od_in:12,below_in:6,cover_in:6});
  near(rock.net_bedding_cy,fill.embedment_rock_cy);
  near(rock.zone_cy+fill.backfill_compacted_cy,cut.bank_cy);
  near(fill.reused_bank_cy + fill.spoil_bank_cy,cut.bank_cy);
});
test("A weight-limited haul carries the governing count through pricing", () => {
  const truck=run("dump_truck_loads",{basis:"bank",quantity_cy:1000,bank_lb_cy:3200,loose_lb_cy:2560,truck_loose_cy:12,payload_tons:14});
  const input={bank_cy:1000,swell_pct:25,truck_loose_cy:12,one_way_miles:8,loaded_mph:30,empty_mph:30,load_minutes:5,dump_minutes:3,hourly_rate:120,dump_fee_per_load:10};
  const price=run("dirt_hauling_cost",{...input,minimum_loads:truck.loads});
  assert.equal(price.loads_by_volume,105);
  assert.equal(price.loads,115);
  near(price.total_cost,10350);
  assert.throws(()=>run("dirt_hauling_cost",{...input,loaded_mph:0}));
  assert.throws(()=>run("dirt_hauling_cost",{...input,minimum_loads:2.5}));
  assert.throws(()=>run("dirt_hauling_cost",{...input,load_minutes:0,dump_minutes:0,one_way_miles:0}));
});
