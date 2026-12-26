// Picks are indexed by original trace, independent of section orientation.
const marks = new Map(), pickHistory = [];
let picking = false;
const pickMeta=new Map();
function replaceMarks(next,meta){
  pickHistory.push({marks:new Map(marks),meta:new Map(pickMeta)});
  marks.clear();pickMeta.clear();
  for(const [i,j] of next)marks.set(i,j);
  for(const [i,v] of meta)pickMeta.set(i,v);
  syncMarks();draw();
}
function togglePick(value = !picking) {
  picking = value;
  $("pencil").setAttribute("aria-pressed", String(value));
  $("pencil").textContent = value ? "Picking · Esc to stop" : "Pick horizon";
}
function syncMarks() {
  $("clearMarks").disabled=!marks.size;
  $("undoPick").disabled = !pickHistory.length;
  $("pickOut").disabled = !marks.size;
  $("countPicks").textContent = marks.size + " picks · save in Projects";
}
function clearInterpretation() {
  marks.clear();
  pickMeta.clear();
  pickHistory.length = 0;
  togglePick(false);
  syncMarks();
  hideProbe();
}
function reversePick() {
  if (!pickHistory.length) return;
  const prior=pickHistory.pop();
  if(prior.marks){
    marks.clear();pickMeta.clear();
    for(const [i,j] of prior.marks)marks.set(i,j);
    for(const [i,p] of prior.meta)pickMeta.set(i,p);
  }else{
    const [i,j,p]=prior;
    if(j===undefined)marks.delete(i);else marks.set(i,j);
    if(p)pickMeta.set(i,p);else pickMeta.delete(i);
  }
  syncMarks();
  draw();
}
function exportPicks() {
  const rows = [...marks].sort((a,b)=>a[0]-b[0]).map(([i,j]) =>
    (grid.volume ? keys[i].replace("/",",") : i+1) + "," + time(j));
  download("strata-horizon-ms.csv",rows.join("\n"),"text/csv");
}
function layoutSections() {
  const q = $("focusPane").selectedIndex;
  plots.forEach((el,i)=>el.parentElement.hidden = !!q && i+1 !== q);
  document.querySelector(".plots").classList.toggle("single",!!q);
  draw();
}
function focusSections() {
  const on = $("sections").classList.toggle("expanded");
  $("expand").textContent = on ? "Exit focus" : "Focus mode";
  draw();
}
function sampleAt(e,el) {
  const top = zoomed ? l : 0, count = zoomed ? h-l+1 : m;
  const y = (e.offsetY-23)/(el.clientHeight-36);
  if (e.offsetX<43 || e.offsetX>=el.clientWidth-9 || y<0 || y>=1) return -1;
  return top + Math.floor(y*count);
}
function recordPick(e,el) {
  let j = sampleAt(e,el);
  if (j<0) return false;
  if (!picking) return true;
  const i = traceAt(e), q = plots.indexOf(el), mode = $("snapMode").selectedIndex;
  const value = t => q===0 ? A[t][i] : B[t-s]?.[i] - (q===2 ? A[t][i] : 0);
  if (!Number.isFinite(value(j))) return false;
  if(mode>=3){
    const sign=mode===3?1:-1;
    const center=indices.indexOf(i);
    let nearest;
    for(let d=1;d<indices.length&&nearest===undefined;d++){
      for(const x of [center-d,center+d]){
        if(marks.has(indices[x])){nearest=indices[x];break}
      }
    }
    const hit=nearest===undefined?snapEvent(A,i,j,sign,4):
      followEvent(A,{i:nearest,j:marks.get(nearest),sign},i,j,
        {low:zoomed?l:0,high:zoomed?h:m-1,step:5,radius:7,cut:.7})?.j;
    if(hit==null||(zoomed&&(hit<l||hit>h))){
      $("probe").textContent="No matching baseline event. Move closer or place a manual seed.";
      return false;
    }
    j=hit;
  }else if (mode) {
    const origin = j, sign = mode===1 ? 1 : -1;
    for (let d=1;d<=4;d++) for (const t of [origin-d,origin+d]) {
      if (t < (zoomed?l:0) || t > (zoomed?h:m-1)) continue;
      if (sign*value(t)>sign*value(j)) j=t;
    }
  }
  pickHistory.push([i,marks.get(i),pickMeta.get(i)]);
  pickMeta.delete(i);
  marks.set(i,j);
  syncMarks();
  return true;
}
function overlayPicks(c,w,height,top,bottom) {
  if (!marks.size) return;
  c.save();
  c.fillStyle="#ffce47";
  c.strokeStyle="#362405";
  c.lineWidth=1.2;
  indices.forEach((i,x)=>{
    const j=marks.get(i);
    if (j===undefined || j<top || j>bottom) return;
    c.fillStyle=pickColor(pickMeta.get(i)?.kind);
    c.beginPath();
    c.arc(43+(x+.5)*w/indices.length,23+(j-top+.5)*height/(bottom-top+1),3.5,0,2*Math.PI);
    c.fill(); c.stroke();
  });
  c.restore();
}
function hideProbe() {
  for (const el of plots) el.parentElement.classList.remove("tracking");
  $("probe").textContent="Hover to inspect amplitudes · click to select a trace";
}
function initInterpretation() {
  for (const el of plots) {
    el.onpointerleave=hideProbe;
    el.onpointermove=e=>{
      const j=sampleAt(e,el);
      if (j<0) return hideProbe();
      const i=traceAt(e), a=A[j][i], b=B[j-s]?.[i];
      const fmtAmp=v=>Number.isFinite(v)?v.toPrecision(4):"—";
      $("probe").textContent=(grid.volume?"IL/XL "+keys[i]:"Trace "+(i+1))+
        "   ·   "+fmt(time(j))+" ms   ·   B "+fmtAmp(a)+"   M "+fmtAmp(b)+"   Δ "+fmtAmp(b-a);
      for (const pane of plots) {
        const box=pane.parentElement;
        box.classList.add("tracking");
        box.style.setProperty("--cx",e.offsetX+"px");
        box.style.setProperty("--cy",(pane.offsetTop+e.offsetY)+"px");
      }
    };
  }
  document.addEventListener("keydown",e=>{
    if (view!=="sections" || document.querySelector("dialog[open]")) return;
    if (e.key==="Escape") {
      if (picking) togglePick(false);
      else if ($("sections").classList.contains("expanded")) focusSections();
    }
  });
}
