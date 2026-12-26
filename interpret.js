// Picks are indexed by original trace, independent of section orientation.
const marks = new Map(), pickHistory = [];
let picking = false;
function togglePick(value = !picking) {
  picking = value;
  $("pencil").setAttribute("aria-pressed", String(value));
  $("pencil").textContent = value ? "Picking · Esc to stop" : "Pick horizon";
}
function syncMarks() {
  $("undoPick").disabled = !pickHistory.length;
  $("pickOut").disabled = !marks.size;
  $("countPicks").textContent = marks.size + " picks · save in Projects";
}
function clearInterpretation() {
  marks.clear();
  pickHistory.length = 0;
  togglePick(false);
  syncMarks();
  hideProbe();
}
function reversePick() {
  if (!pickHistory.length) return;
  const [i,j] = pickHistory.pop();
  if (j === undefined) marks.delete(i); else marks.set(i,j);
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
  if (mode) {
    const origin = j, sign = mode===1 ? 1 : -1;
    for (let d=1;d<=4;d++) for (const t of [origin-d,origin+d]) {
      if (t < (zoomed?l:0) || t > (zoomed?h:m-1)) continue;
      if (sign*value(t)>sign*value(j)) j=t;
    }
  }
  pickHistory.push([i,marks.get(i)]);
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
