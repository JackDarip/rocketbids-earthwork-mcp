// Calculator script copied from https://rocketbidsai.com/tools/trench-slope-calculator/ (Dec 2026) for the parity test.
// Do not edit; refresh it from the live page if the page's math changes.
{

  const $=id=>document.getElementById(id);
  const n=v=>{const x=parseFloat(v);return Number.isFinite(x)&&x>0?x:0};
  const fmt=(x,d=1)=>Number.isFinite(x)?x.toLocaleString("en-US",{maximumFractionDigits:d,minimumFractionDigits:d}):"\u2013";

  const f=$("ts-calc");
  const S={rock:0,A:0.75,Ast:0.5,B:1,C:1.5};
  const calc=()=>{
    const d=Object.fromEntries(new FormData(f));
    const D=n(d.dep),W=n(d.wid),L=n(d.len),sw=n(d.swell);
    let s=S[d.soil], warn=[];
    if(d.soil==="Ast"&&D>12){s=0.75;warn.push("Short-term Type A over 12 ft deep uses 3/4:1.");}
    if(D>20)warn.push("Over 20 ft deep: OSHA requires sloping or benching designed by a registered professional engineer.");
    if(D<5&&d.soil!=="rock")warn.push("Under 5 ft: a protective system may not be required if a competent person finds no indication of a potential cave-in.");
    const top=W+2*s*D, cf=L*D*(W+s*D), bank=cf/27;
    $("ts-slope").textContent=s===0?"Vertical":(fmt(s,2).replace(/\.?0+$/,"")+":1");
    $("ts-ang").textContent=s===0?"90\u00b0":fmt(Math.atan(1/s)*180/Math.PI,0)+"\u00b0";
    $("ts-back").textContent=fmt(s*D,2)+" ft";
    $("ts-top").textContent=fmt(top,2)+" ft";
    $("ts-bank").textContent=fmt(bank)+" CY";
    $("ts-loose").textContent=fmt(bank*(1+sw/100))+" CY";
    $("ts-warn").textContent=warn.join(" ");
  };
  f.addEventListener("input",calc);f.addEventListener("change",calc);calc();
}
