// Calculator script copied from https://rocketbidsai.com/tools/dump-truck-load-calculator/ (Dec 2026) for the parity test.
// Do not edit; refresh it from the live page if the page's math changes.
{

  const $=id=>document.getElementById(id);
  const n=v=>{const x=parseFloat(v);return Number.isFinite(x)&&x>0?x:0};
  const fmt=(x,d=1)=>Number.isFinite(x)?x.toLocaleString("en-US",{maximumFractionDigits:d,minimumFractionDigits:d}):"\u2013";

  const f=$("dt-calc"), sel=f.elements.mat;
  sel.addEventListener("change",()=>{const o=sel.selectedOptions[0];if(o.dataset.loose){f.elements.lw.value=o.dataset.loose;f.elements.bw.value=o.dataset.bank;}calc();});
  const calc=()=>{
    const d=Object.fromEntries(new FormData(f));
    const q=n(d.qty),lw=n(d.lw),bw=n(d.bw),cap=n(d.cap),pay=n(d.pay);
    const lcy=d.state==="bank"?(lw?q*bw/lw:0):q;
    const tons=lcy*lw/2000, lv=cap?lcy/cap:0, lwt=pay?tons/pay:0, loads=Math.ceil(Math.max(lv,lwt));
    $("dt-lcy").textContent=fmt(lcy);
    $("dt-tons").textContent=fmt(tons);
    $("dt-lv").textContent=fmt(lv,1);
    $("dt-lw").textContent=fmt(lwt,1);
    $("dt-loads").textContent=loads?loads.toLocaleString("en-US"):"\u2013";
    $("dt-lim").textContent=lv>=lwt?"Volume (truck fills first)":"Weight (payload first)";
  };
  f.addEventListener("input",calc);calc();
}
