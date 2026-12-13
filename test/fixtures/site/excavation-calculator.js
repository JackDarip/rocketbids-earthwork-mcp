// Calculator script copied from https://rocketbidsai.com/tools/excavation-calculator/ (Dec 2026) for the parity test.
// Do not edit; refresh it from the live page if the page's math changes.
{
  const top=document.getElementById("top");
  
  const f=document.getElementById("xcalc"), $=id=>document.getElementById(id);
  const n=v=>{const x=parseFloat(v);return Number.isFinite(x)&&x>0?x:0};
  const fmt=(x,d=1)=>x.toLocaleString("en-US",{maximumFractionDigits:d,minimumFractionDigits:d});
  const calc=()=>{
    const d=Object.fromEntries(new FormData(f)), trench=d.shape==="trench";
    const L=n(d.len),W=n(d.wid),D=n(d.dep),S=n(d.slope),sw=n(d.swell),T=n(d.truck),od=n(d.pod)/12;
    let cf;
    if(trench){cf=L*D*(W+S*D);}
    else{const a1=L*W,L2=L+2*S*D,W2=W+2*S*D,a2=L2*W2;cf=D/3*(a1+a2+Math.sqrt(a1*a2));}
    const bank=cf/27, loose=bank*(1+sw/100), pipe=trench?Math.PI*od*od/4*L/27:0;
    $("x-bank").textContent=fmt(bank);
    $("x-loose").textContent=fmt(loose)+" CY";
    $("x-trucks").textContent=T?Math.ceil(loose/T).toLocaleString("en-US"):"-";
    $("x-top").textContent=fmt(W+2*S*D,2)+" ft";
    $("x-pipe").textContent=fmt(pipe)+" CY";
    $("x-back").textContent=fmt(Math.max(bank-pipe,0))+" CY";
    document.querySelectorAll(".t-only,.pipe-row").forEach(e=>e.hidden=!trench);
    const s=$("x-fig"),top=W+2*S*D||1,sc=260/Math.max(top,1),h=Math.min(120,D*sc)||1,bw=W*sc,tw=top*sc,x0=160-tw/2,b0=160-bw/2;
    s.innerHTML=`<rect x="0" y="0" width="320" height="30" fill="#13285A"/><path d="M0 30H${x0}L${b0} ${30+h}H${b0+bw}L${x0+tw} 30H320V170H0Z" fill="#3a2a1e"/><path d="M${x0} 30L${b0} ${30+h}H${b0+bw}L${x0+tw} 30" fill="none" stroke="#FB923C" stroke-width="2"/><text x="160" y="22" fill="#C9D2E6" font-size="12" text-anchor="middle">top ${fmt(top,1)} ft</text><text x="160" y="${Math.min(45+h,165)}" fill="#F3EFE6" font-size="12" text-anchor="middle">bottom ${fmt(W,1)} ft · depth ${fmt(D,1)} ft</text>`;
  };
  f.addEventListener("input",calc);calc();

}
