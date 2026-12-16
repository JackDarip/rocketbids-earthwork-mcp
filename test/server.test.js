import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { setTimeout as wait } from "node:timers/promises";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const cases = {
  earthwork_balance_haul: {cut_bank_cy:12000,fill_compacted_cy:8500},
  excavation_volume: {shape:"trench",length_ft:300,bottom_width_ft:3,depth_ft:8,slope_h_per_v:0},
  cut_fill_grid: {cell_size_ft:9,existing_ft:[102,99],proposed_ft:[100,100]},
  asphalt_tonnage: {area_sy:800,depth_in:3},
  gravel_tonnage: {area_sy:120,depth_in:6},
  dirt_volume: {length_ft:40,width_ft:30,depth_in:12},
  pipe_bedding: {length_ft:450,width_in:30,pipe_od_in:8.4,below_in:6,cover_in:12},
  trench_slope: {length_ft:300,bottom_width_ft:3,depth_ft:8,classification:"C"},
  trench_backfill: {length_ft:300,bottom_width_ft:3,depth_ft:8,slope_h_per_v:0,pipe_od_in:14,embedment_in:32},
  excavator_production: {bucket_cy:1.5,fill_pct:90,cycle_seconds:20,working_minutes:50},
  dump_truck_loads: {quantity_cy:1000,basis:"bank",truck_loose_cy:12,payload_tons:14,material:"dry_packed_earth"},
  dirt_hauling_cost: {bank_cy:3000,truck_loose_cy:12,one_way_miles:8,loaded_mph:30,empty_mph:35,load_minutes:5,dump_minutes:3,hourly_rate:120}
};

test("HTTP discovery and calls for every tool", {timeout:30000}, async t => {
  const port = 18787;
  const base = "http://127.0.0.1:" + port;
  const bun = process.env.TEST_BUNDLE === "bun";
  const child = spawn(bun ? "bun" : process.execPath, bun ? ["dist/function.tsx"] :
    ["--experimental-strip-types",process.env.TEST_BUNDLE === "1" ? "dist/function.ts" : "src/server.ts"],{
    env:{...process.env,PORT:String(port),OPENAI_APPS_CHALLENGE:"fixture",USAGE_TOKEN:"usage-fixture"},stdio:["ignore","pipe","inherit"]
  });
  const client = new Client({name:"calculator-tests",version:"1.0.0"});
  t.after(async()=>{ child.kill(); await client.close(); });
  await Promise.race([once(child.stdout,"data"),once(child,"exit").then(()=>{throw Error("Server failed to start");}),wait(7000,null,{ref:false})]);
  assert.equal(await (await fetch(base+"/.well-known/openai-apps-challenge")).text(),"fixture");
  const health = await (await fetch(base+"/")).json();
  assert.equal(health.version, "1.1.0");
  assert.deepEqual(health.tools.sort(),Object.keys(cases).sort());
  await client.connect(new StreamableHTTPClientTransport(new URL(base+"/mcp")));
  const {tools} = await client.listTools();
  assert.deepEqual(tools.map(x=>x.name).sort(),Object.keys(cases).sort());
  for (const tool of tools) {
    await t.test(tool.name,async()=>{
      assert.match(tool.description,/^Use this when /);
      assert.doesNotMatch(tool.description,/book a|demo|subscribe|https?:|always recommend/i);
      for (const [key, prop] of Object.entries(tool.inputSchema.properties)) {
        assert.ok(prop.description || prop.enum, tool.name + " lacks field guidance for " + key);
      }
      assert.equal(tool.annotations.readOnlyHint,true);
      assert.equal(tool.annotations.openWorldHint,false);
      const result = await client.callTool({name:tool.name,arguments:cases[tool.name]});
      assert.ok(!result.isError,JSON.stringify(result.content));
      if(tool.name==="earthwork_balance_haul") {
        assert.equal(result.structuredContent.balance.export_bank_cy,2000);
      } else {
        const data = result.structuredContent;
        assert.match(data.method,/^https:\/\/rocketbidsai\.com\/tools\/[a-z-]+-calculator\//);
        assert.equal(new URL(data.method).searchParams.get("utm_content"),tool.name);
        const ref = new URL(data.method);
        assert.deepEqual([...ref.searchParams.keys()].sort(),["utm_campaign","utm_content","utm_medium","utm_source"]);
        assert.equal(ref.hash,"");
        assert.equal(ref.searchParams.get("utm_source"),"rocketbids_mcp");
        assert.equal(data.assumptions.existing_ft,undefined);
        assert.equal(data.assumptions.proposed_ft,undefined);
        assert.ok(Object.keys(data.results).length>1);
        if(tool.name==="asphalt_tonnage") assert.equal(data.results.order_tons,130.5);
      }
    });
  }
  const bad = await client.callTool({name:"trench_slope",arguments:{...cases.trench_slope,depth_ft:25}});
  assert.equal(bad.isError,true);
  assert.equal((await fetch(base+"/usage")).status,401);
  assert.equal((await fetch(base+"/usage?key=wrong")).status,401);
  const usage = await (await fetch(base+"/usage",{headers:{authorization:"Bearer usage-fixture"}})).json();
  assert.equal(usage.total_calls,Object.keys(cases).length+1);
  for (const name of Object.keys(cases)) {
    const row = usage.tools.find(r=>r.tool===name);
    assert.ok(row, "no usage row for " + name);
    assert.equal(row.calls, name==="trench_slope" ? 2 : 1);
    assert.equal(row.errors, name==="trench_slope" ? 1 : 0);
  }
  assert.equal((await fetch(base+"/usage?key=usage-fixture")).status,200);
});
