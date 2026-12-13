// Calculator script copied from https://rocketbidsai.com/tools/cut-and-fill-calculator/ (Dec 2026) for the parity test.
// Do not edit; refresh it from the live page if the page's math changes.
{
  const top=document.getElementById("top");
  
  const f=document.getElementById("cfcalc"),g=document.getElementById("cf-grid"),$=id=>document.getElementById(id);
  const n=(v,d=0)=>{const x=parseFloat(v);return Number.isFinite(x)?x:d};
  const fmt=x=>x.toLocaleString("en-US",{maximumFractionDigits:0});
  let ex={},pr={};
  const sample=(r,c)=>[101.4-0.9*r+0.3*c,100.8+0.2*r-0.1*c];
  const build=()=>{
    const R=Math.min(8,Math.max(1,Math.round(n(f.rows.value,3)))),C=Math.min(8,Math.max(1,Math.round(n(f.cols.value,4))));
    let h='<thead><tr><th scope="col">Cell</th>'+Array.from({length:C},(_,c)=>`<th scope="col">Col ${c+1}</th>`).join("")+'</tr></thead><tbody>';
    for(let r=0;r<R;r++){h+=`<tr><th scope="row">Row ${r+1}</th>`;for(let c=0;c<C;c++){const k=r+"_"+c,[e,p]=sample(r,c);
      if(!(k in ex))ex[k]=e.toFixed(1);if(!(k in pr))pr[k]=p.toFixed(1);
      h+=`<td><input data-k="${k}" data-t="e" type="number" step="any" inputmode="decimal" value="${ex[k]}" aria-label="Row ${r+1} column ${c+1} existing"><input data-k="${k}" data-t="p" type="number" step="any" inputmode="decimal" value="${pr[k]}" aria-label="Row ${r+1} column ${c+1} proposed"><span class="d" id="d_${k}"></span></td>`;}
      h+="</tr>";}
    g.innerHTML=h+"</tbody>";calc();
  };
  const calc=()=>{
    const cell=Math.max(0,n(f.cell.value)),sh=Math.min(99,Math.max(0,n(f.shrink.value))),sw=Math.max(0,n(f.swell.value));
    let cut=0,fill=0;
    g.querySelectorAll("td").forEach(td=>{const [e,p]=td.querySelectorAll("input"),d=n(e.value)-n(p.value),v=d*cell*cell/27;
      if(v>0)cut+=v;else fill-=v;const s=td.querySelector(".d");s.textContent=(d>0?"cut ":d<0?"fill ":"")+Math.abs(d).toFixed(1)+" ft";s.dataset.s=d>0?"c":d<0?"f":"";});
    const need=fill/(1-sh/100),net=cut-need;
    $("cf-cut").textContent=fmt(cut)+" CY";$("cf-fill").textContent=fmt(fill)+" CY";$("cf-need").textContent=fmt(need)+" CY";
    $("cf-net").textContent=fmt(Math.abs(net));$("cf-netl").textContent=net>=0?"bank CY to export":"bank CY to import";
    $("cf-haul").textContent=fmt(Math.abs(net)*(net>=0?1+sw/100:1))+" CY"+(net>=0?" out":" in (bank)");
  };
  g.addEventListener("input",e=>{const t=e.target;if(t.dataset.k){(t.dataset.t==="e"?ex:pr)[t.dataset.k]=t.value;calc();}});
  f.addEventListener("input",e=>{if(e.target.name==="rows"||e.target.name==="cols")build();else if(!e.target.dataset.k)calc();});
  build();

}
