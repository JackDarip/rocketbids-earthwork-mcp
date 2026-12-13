// Calculator script copied from https://rocketbidsai.com/tools/excavator-production-calculator/ (Dec 2026) for the parity test.
// Do not edit; refresh it from the live page if the page's math changes.
{

  const $=id=>document.getElementById(id);
  const n=v=>{const x=parseFloat(v);return Number.isFinite(x)&&x>0?x:0};
  const fmt=(x,d=1)=>Number.isFinite(x)?x.toLocaleString("en-US",{maximumFractionDigits:d,minimumFractionDigits:d}):"\u2013";

  const f=$("ep-calc");
  const calc=()=>{
    const d=Object.fromEntries(new FormData(f));
    const b=n(d.bucket),fi=n(d.fill)/100,c=n(d.cycle),m=Math.min(n(d.mins),60),sw=n(d.swell),h=n(d.hours),q=n(d.qty);
    const cyc=c?3600/c:0, lcy=b*fi*cyc*m/60, bcy=lcy/(1+sw/100), day=bcy*h;
    $("ep-cyc").textContent=fmt(cyc,0);
    $("ep-lcy").textContent=fmt(lcy);
    $("ep-bcy").textContent=fmt(bcy);
    $("ep-day").textContent=fmt(day,0);
    $("ep-days").textContent=q&&day?fmt(q/day,1):"\u2013";
  };
  f.addEventListener("input",calc);calc();
}
