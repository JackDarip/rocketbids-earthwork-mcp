// Calculator script copied from https://rocketbidsai.com/tools/trench-backfill-calculator/ (Dec 2026) for the parity test.
// Do not edit; refresh it from the live page if the page's math changes.
{

  const $=id=>document.getElementById(id);
  const n=v=>{const x=parseFloat(v);return Number.isFinite(x)&&x>0?x:0};
  const fmt=(x,d=1)=>Number.isFinite(x)?x.toLocaleString("en-US",{maximumFractionDigits:d,minimumFractionDigits:d}):"\u2013";

  const f=$("tb-calc");
  const calc=()=>{
    const d=Object.fromEntries(new FormData(f));
    const L=n(d.len),W=n(d.wid),D=n(d.dep),S=n(d.slope),od=n(d.od)/12,he=Math.min(n(d.emb)/12,D),sh=Math.min(n(d.shrink),59),sw=n(d.swell);
    const total=D*(W+S*D), embA=he*(W+S*he), pipeA=Math.PI*od*od/4;
    const exc=total*L/27, emb=Math.max(embA-pipeA,0)*L/27, back=Math.max(total-embA,0)*L/27;
    const need=back/(1-sh/100), spoil=exc-need;
    $("tb-exc").textContent=fmt(exc)+" bank CY";
    $("tb-emb").textContent=fmt(emb)+" CY";
    $("tb-back").textContent=fmt(back);
    $("tb-need").textContent=fmt(need)+" bank CY";
    $("tb-spoil").textContent=spoil>=0?fmt(spoil)+" bank CY":"short "+fmt(-spoil)+" bank CY";
    $("tb-haul").textContent=spoil>=0?fmt(spoil*(1+sw/100))+" loose CY":"import needed";
  };
  f.addEventListener("input",calc);calc();
}
