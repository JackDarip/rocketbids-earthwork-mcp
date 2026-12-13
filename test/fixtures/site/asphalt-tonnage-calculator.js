// Calculator script copied from https://rocketbidsai.com/tools/asphalt-tonnage-calculator/ (Dec 2026) for the parity test.
// Do not edit; refresh it from the live page if the page's math changes.
const $ = (f, n) => f.elements[n];
const num = (f, n) => { const v = parseFloat($(f, n).value); return Number.isFinite(v) ? v : 0; };
const fmt = (x, d = 0) => (Number.isFinite(x) ? x : 0).toLocaleString("en-US", { maximumFractionDigits: d, minimumFractionDigits: d });
const money = x => "$" + fmt(x, 0);
const set = (id, v) => { const e = document.getElementById(id); if (e) e.textContent = v; };

const f = document.getElementById("calc");
function run(){
  const sy = num(f,"sy");
  const area = sy > 0 ? sy * 9 : num(f,"len") * num(f,"wid");
  const vol = area * num(f,"thk") / 12;
  const net = vol * num(f,"dens") / 2000;
  const tons = net * (1 + num(f,"waste")/100);
  const truck = num(f,"truck"), price = num(f,"price");
  set("r-tons", fmt(tons, 1));
  set("r-area", fmt(area) + " sq ft");
  set("r-sy", fmt(area/9, 1));
  set("r-vol", fmt(vol) + " cu ft (" + fmt(vol/27, 1) + " cu yd)");
  set("r-net", fmt(net, 1));
  set("r-lbsy", area > 0 ? fmt(net*2000/(area/9), 0) + " lb" : "0");
  set("r-loads", truck > 0 ? fmt(Math.ceil(tons/truck)) : "-");
  set("r-cost", price > 0 ? money(tons*price) : "-");
}
f.addEventListener("input", run); run();
