// Calculator script copied from https://rocketbidsai.com/tools/gravel-tonnage-calculator/ (Dec 2026) for the parity test.
// Do not edit; refresh it from the live page if the page's math changes.
const $ = (f, n) => f.elements[n];
const num = (f, n) => { const v = parseFloat($(f, n).value); return Number.isFinite(v) ? v : 0; };
const fmt = (x, d = 0) => (Number.isFinite(x) ? x : 0).toLocaleString("en-US", { maximumFractionDigits: d, minimumFractionDigits: d });
const money = x => "$" + fmt(x, 0);
const set = (id, v) => { const e = document.getElementById(id); if (e) e.textContent = v; };

const f = document.getElementById("calc");
$(f,"mat").addEventListener("change", () => { const v = $(f,"mat").value; if (v !== "custom") $(f,"tpc").value = v; run(); });
function run(){
  const area = num(f,"len") * num(f,"wid");
  const cy = area * num(f,"dep") / 12 / 27;
  const net = cy * num(f,"tpc");
  const tons = net * (1 + num(f,"extra")/100);
  const truck = num(f,"truck"), price = num(f,"price");
  set("r-tons", fmt(tons, 1));
  set("r-area", fmt(area) + " sq ft");
  set("r-cy", fmt(cy, 1));
  set("r-net", fmt(net, 1));
  set("r-loads", truck > 0 ? fmt(Math.ceil(tons/truck)) : "-");
  set("r-cost", price > 0 ? money(tons*price) : "-");
}
f.addEventListener("input", run); run();
