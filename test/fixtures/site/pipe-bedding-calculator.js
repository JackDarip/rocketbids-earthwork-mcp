// Calculator script copied from https://rocketbidsai.com/tools/pipe-bedding-calculator/ (Dec 2026) for the parity test.
// Do not edit; refresh it from the live page if the page's math changes.
const $ = (f, n) => f.elements[n];
const num = (f, n) => { const v = parseFloat($(f, n).value); return Number.isFinite(v) ? v : 0; };
const fmt = (x, d = 0) => (Number.isFinite(x) ? x : 0).toLocaleString("en-US", { maximumFractionDigits: d, minimumFractionDigits: d });
const money = x => "$" + fmt(x, 0);
const set = (id, v) => { const e = document.getElementById(id); if (e) e.textContent = v; };

const f = document.getElementById("calc");
function run(){
  const L = num(f,"len"), w = num(f,"tw")/12, od = num(f,"od")/12;
  const h = (num(f,"below") + num(f,"od") + num(f,"over"))/12;
  const zone = w*h, pipe = Math.PI*Math.pow(od/2,2);
  const perft = Math.max(zone - pipe, 0);
  const net = perft*L/27, cy = net*(1+num(f,"extra")/100);
  set("r-cy", fmt(cy,1));
  set("r-h", fmt(h,2) + " ft");
  set("r-zone", fmt(zone,2) + " sq ft per ft");
  set("r-pipe", fmt(pipe,3) + " sq ft per ft");
  set("r-pf", fmt(perft,2) + " cu ft");
  set("r-tons", fmt(cy*num(f,"tpc"),1));
}
f.addEventListener("input", run); run();
