// Calculator script copied from https://rocketbidsai.com/tools/dirt-hauling-cost-calculator/ (Dec 2026) for the parity test.
// Do not edit; refresh it from the live page if the page's math changes.
{

  const $=id=>document.getElementById(id);
  const n=v=>{const x=parseFloat(v);return Number.isFinite(x)&&x>0?x:0};
  const fmt=(x,d=1)=>Number.isFinite(x)?x.toLocaleString("en-US",{maximumFractionDigits:d,minimumFractionDigits:d}):"\u2013";

  const f=$("hc-calc"), usd=x=>Number.isFinite(x)?"$"+x.toLocaleString("en-US",{maximumFractionDigits:2,minimumFractionDigits:2}):"\u2013";
  const calc=()=>{
    const d=Object.fromEntries(new FormData(f));
    const q=n(d.qty),sw=n(d.swell),cap=n(d.cap),mi=n(d.miles),vl=n(d.mphl),ve=n(d.mphe),ld=n(d.load),dp=n(d.dump),rate=n(d.rate),fee=n(d.fee),h=n(d.hours);
    const cyc=ld+dp+(vl?mi/vl*60:0)+(ve?mi/ve*60:0);
    const lcy=q*(1+sw/100), loads=cap?Math.ceil(lcy/cap):0, hrs=loads*cyc/60;
    const cpl=rate*cyc/60+fee, tot=cpl*loads;
    $("hc-cyc").textContent=fmt(cyc,1)+" min";
    $("hc-loads").textContent=loads.toLocaleString("en-US");
    $("hc-hrs").textContent=fmt(hrs,1);
    $("hc-cpl").textContent=usd(cpl);
    $("hc-tot").textContent=usd(tot);
    $("hc-cpy").textContent=q?usd(tot/q):"\u2013";
    $("hc-days").textContent=h?fmt(hrs/h,1):"\u2013";
  };
  f.addEventListener("input",calc);calc();
}
