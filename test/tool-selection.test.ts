// Rough check that each tool's description points to the right tool for common questions.
// It scores every question against every description with TF-IDF and expects the intended
// tool to rank first. The "use <other tool> instead" sentences are left out of the scoring,
// because a model reads those as pointers away from the tool, while word matching cannot.
// A model choosing tools does better than this; real choices show up in the tool_call logs.

import { test } from "node:test";
import assert from "node:assert/strict";
import { CALC_TOOLS, EARTHWORK_DESCRIPTION } from "../src/tools.ts";

const TOOLS: Record<string, string> = { earthwork_balance_haul: EARTHWORK_DESCRIPTION };
for (const t of CALC_TOOLS) TOOLS[t.name] = t.title + ". " + t.description;
const names = Object.keys(TOOLS);

export const QUESTIONS: [string, string][] = [
  ["I have 12,000 CY of cut and 8,000 CY of fill. Do I import or export and how many trucks?", "earthwork_balance_haul"],
  ["Site balance: 45,000 bank yards cut, 52,000 compacted fill, 15% shrink. Will I need borrow?", "earthwork_balance_haul"],
  ["Mass grading job with cut and fill quantities, what's the export haul going to cost?", "earthwork_balance_haul"],
  ["How many tons of asphalt for a 250 by 120 ft parking lot at 3 inches?", "asphalt_tonnage"],
  ["Tons of hot mix for a 2 inch overlay on 4,000 square yards", "asphalt_tonnage"],
  ["What's the spread rate in lb per square yard for a 1.5 inch HMA lift?", "asphalt_tonnage"],
  ["How much aggregate base do I need under a 60x100 slab, 8 inches thick?", "gravel_tonnage"],
  ["Tons of crushed rock for a gravel driveway 12 ft wide 200 ft long 4 inches deep", "gravel_tonnage"],
  ["How many tons of pea gravel for a 20x30 area 3 inches deep?", "gravel_tonnage"],
  ["How many cubic yards of fill dirt to raise a 40x30 pad 12 inches?", "dirt_volume"],
  ["How much topsoil do I need to spread 4 inches over 5,000 square feet?", "dirt_volume"],
  ["Cubic yards of dirt to fill a low spot 25 by 15 feet, 18 inches deep", "dirt_volume"],
  ["How much bedding rock for 450 ft of 8 inch sewer pipe in a 30 inch wide trench?", "pipe_bedding"],
  ["Pipe embedment quantity: 6 inches under and 12 inches over a 24 inch storm pipe", "pipe_bedding"],
  ["Tons of haunching material for 1,200 ft of water line", "pipe_bedding"],
  ["What will it cost to haul 3,000 bank yards of dirt 8 miles at $120 an hour per truck?", "dirt_hauling_cost"],
  ["Trucking cost per yard to export 10,000 CY to a dump 15 miles away with a tipping fee", "dirt_hauling_cost"],
  ["How many days to haul off 5,000 yards with 4 trucks at a 20 mile round trip?", "dirt_hauling_cost"],
  ["How many dump truck loads is 1,000 yards of wet clay?", "dump_truck_loads"],
  ["Will a 14 ton payload or the 12 yard bed limit my loads of crushed stone?", "dump_truck_loads"],
  ["How many truckloads to move 800 loose cubic yards of sand?", "dump_truck_loads"],
  ["Excavation volume for a trench 450 ft long, 3 ft wide, 8 ft deep with 3/4 to 1 side slopes", "excavation_volume"],
  ["How many yards come out of a basement dig 40x60 and 9 feet deep sloped on all sides?", "excavation_volume"],
  ["Volume of a pond excavation, bottom 50 by 80, 10 ft deep, 2:1 slopes", "excavation_volume"],
  ["How many yards per hour can a 1.5 yard excavator dig?", "excavator_production"],
  ["Excavator production rate with a 2 CY bucket and 22 second cycle", "excavator_production"],
  ["How long will it take my excavator to dig 5,000 bank yards?", "excavator_production"],
  ["How much spoil is left over after backfilling a sewer trench with 14 inch pipe?", "trench_backfill"],
  ["Trench backfill quantity and whether I need to import, 300 ft trench 8 ft deep", "trench_backfill"],
  ["Native backfill above the embedment zone and surplus spoil to haul off for a water main trench", "trench_backfill"],
  ["What slope does OSHA require for Type C soil?", "trench_slope_osha"],
  ["How wide is the top of a 10 ft deep trench in Type B soil?", "trench_slope_osha"],
  ["OSHA maximum allowable slope for a Type A short term excavation 8 ft deep", "trench_slope_osha"],
  ["I have a grid of existing and proposed spot elevations every 50 ft. What's the cut and fill?", "cut_fill_grid"],
  ["Borrow pit method cut and fill from grade shots on a 25 ft grid", "cut_fill_grid"],
  ["Compute earthwork from existing ground and finish grade elevations at each grid point", "cut_fill_grid"],
];

// Units and dimension words appear in nearly every question, so they say nothing about which tool fits.
const STOP = new Set("a an and the of to for in on at by or is it its with from as be if do i my me we you your what how many much will can this that use when are per x ft in inch inche feet foot cy yd long wide deep".split(" "));
const tok = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter((w) => w && !STOP.has(w) && !/^\d+$/.test(w)).map((w) => w.replace(/(ies)$/, "y").replace(/([^s])s$/, "$1"));

function scoringText(name: string, d: string) {
  const sentences = d.split(/(?<=\.)\s+/);
  const others = names.filter((n) => n !== name);
  return sentences.filter((s) => !others.some((o) => s.includes(o))).join(" ");
}
const docs = names.map((n) => tok(scoringText(n, TOOLS[n])));
const df = new Map<string, number>();
for (const d of docs) for (const w of new Set(d)) df.set(w, (df.get(w) ?? 0) + 1);
const idf = (w: string) => Math.log((names.length + 1) / ((df.get(w) ?? 0) + 1)) + 1;
const vec = (ws: string[]) => { const v = new Map<string, number>(); for (const w of ws) v.set(w, (v.get(w) ?? 0) + idf(w)); return v; };
const dv = docs.map(vec);
const cos = (a: Map<string, number>, b: Map<string, number>) => {
  let dot = 0, na = 0, nb = 0;
  for (const [k, x] of a) { na += x * x; dot += x * (b.get(k) ?? 0); }
  for (const x of b.values()) nb += x * x;
  return dot / Math.sqrt(na * nb || 1);
};
export function rank(q: string) {
  const qv = vec(tok(q));
  return names.map((n, i) => [n, cos(qv, dv[i])] as const).sort((a, b) => b[1] - a[1]);
}

test("every tool has a distinct name and a description that says when to use it", () => {
  assert.equal(new Set(names).size, names.length);
  for (const n of names) assert.ok(TOOLS[n].length > 200, n);
});

test(`tool selection: ${QUESTIONS.length} sample questions rank the intended tool first`, () => {
  const misses: string[] = [];
  for (const [q, want] of QUESTIONS) {
    const r = rank(q);
    if (r[0][0] !== want) misses.push(`"${q}" -> ${r[0][0]} (${r[0][1].toFixed(3)}), wanted ${want} (${r.find((x) => x[0] === want)![1].toFixed(3)})`);
  }
  assert.deepEqual(misses, []);
});
