let surfaces={};
function referenceLabel(w){
  if(w.surface==="between")return "H1 → H2";
  return w.surface?w.surface.toUpperCase():w.relative?"Seabed":"Absolute";
}
function showSurfaces(){
  refreshSources();
  for(const id of ["bed","h1","h2"]){
    const select=$(id+"Layer");
    select.replaceChildren(new Option("Copy horizon…",""));
    horizons.forEach((layer,index)=>{
      if(layer.points.size)select.add(new Option(layer.name,index));
    });
    select.hidden=select.options.length===1;
    select.onchange=()=>{
      if(!select.value)return;
      const layer=horizons[+select.value],times=Array.from({length:n},(_,i)=>layer.points.has(i)?time(layer.points.get(i)):null);
      if(id==="bed")clearPicks(times);else setSurface(id,layer.name,times);
      select.value="";
    };
  }
  $("bedUse").disabled=!marks.size;
  for(const id of ["h1","h2"]){
    const entry=surfaces[id];
    $(id+"Info").textContent=entry?entry.name+" · "+entry.times.filter(Number.isFinite).length+" / "+n:"No picks";
    $(id+"Use").disabled=!marks.size;
  }
}
function setSurface(id,name,times){
  surfaces={...surfaces,[id]:{name,times}};
  showSurfaces();
  invalidate();
  showCoverage();
}
function setupSurfaces(){
  for(const id of ["h1","h2"]){
    $(id+"Use").onclick=()=>setSurface(id,activeHorizon.name,Array.from({length:n},(_,i)=>marks.has(i)?time(marks.get(i)):null));
    $(id+"File").onchange=async e=>{
      const file=e.target.files[0],session=priorSetup;
      e.target.value="";
      if(!file)return;
      try{
        if(file.size>2500000)throw Error("Pick file exceeds 2.5 MB.");
        const times=horizon(await file.text(),n,keys);
        if(session===priorSetup)setSurface(id,file.name,times);
      }catch(err){
        if(session===priorSetup)invalidate(err.message+" Previous horizon retained.");
      }
    };
  }
}
function showCoverage(){
  if(editing!==$("windowDialog"))return;
  const config=windowSettings(),bed=bedPicks||Array(n).fill($("bed").valueAsNumber);
  const labels=config.windows.map((w,i)=>{
    const ranges=bounds(w,bed,n,m,t0,dt,s,0,surfaces);
    return "W"+(i+1)+"   "+ranges.filter((g,j)=>g&&!surveyAudit?.excluded[j]).length+" / "+n;
  });
  $("coverage").textContent="Complete traces    "+labels.join("    ·    ");
}
let bedPicks = null,
  winResult = null,
  loadId = 0;
function invalidate(msg = "Settings changed. Calculate maps to refresh.") {
  winResult = null;
  if (editing) {
    editing.querySelector(".feedback").textContent = msg.startsWith(
      "Settings changed",
    )
      ? ""
      : msg;
    $("preview").hidden = true;
  }
  $("winOutput").hidden = true;
  $("winMessage").textContent = msg;
}
function windowSettings() {
  return {
    windows: [...$("winList").children].map((row) => ({
      relative: row.querySelector("select").value==="bed",
      surface: row.querySelector("select").selectedIndex>=2?row.querySelector("select").value:undefined,
      start: row.querySelector(".from").valueAsNumber,
      end: row.querySelector(".to").valueAsNumber,
    })),
    bed: $("bed").value,
    picks: bedPicks,
    surfaces,
    phase: $("phaseModel").value,
    train: $("train").value,
    taps: $("taps").value,
    damping: $("damping").value,
  };
}
function syncList() {
  const prior = $("train").value;
  $("train").replaceChildren(
    new Option("Off · maps only", "off"),
    new Option("Select calculation window…", ""),
  );
  $("target").replaceChildren();
  Array.from($("winList").children).forEach((row, i) => {
    row.querySelector("b").textContent = "W" + (i + 1);
    row.querySelector("button").disabled = $("winList").children.length === 1;
    $("train").add(new Option("W" + (i + 1) + " → all windows", String(i)));
    $("target").add(new Option("Window " + (i + 1), String(i)));
  });
  $("train").value = prior || "off";
}
function addWindow(win) {
  if(!win)win=surfaces.h1&&surfaces.h2?{surface:"between",start:0,end:0}:
    surfaces.h1||surfaces.h2?{surface:surfaces.h1?"h1":"h2",start:-40,end:40}:
    {relative:false,start:time(l),end:time(h)};
  if ($("winList").children.length >= 8) {
    $("winMessage").textContent = "Up to eight windows per calculation.";
    return;
  }
  const row = document.createElement("div");
  row.className = "row";
  row.innerHTML =
    '<b></b><select aria-label="Time reference"><option value="absolute">Absolute ms</option><option value="bed">Seabed + ms</option><option value="h1">H1 + ms</option><option value="h2">H2 + ms</option><option value="between">H1 → H2</option></select><input class="from" type="number" step="any" aria-label="Window start"> to <input class="to" type="number" step="any" aria-label="Window end"><button aria-label="Remove window">×</button>';
  const select=row.querySelector("select");
  select.value=win.surface||(win.relative?"bed":"absolute");
  select.onchange=()=>{
    const between=select.value==="between",absolute=select.value==="absolute";
    row.querySelector(".from").value=absolute?time(l):between?0:-40;
    row.querySelector(".to").value=absolute?time(h):between?0:40;
    invalidate();
    showCoverage();
  };
  row.querySelector(".from").value = win.start;
  row.querySelector(".to").value = win.end;
  row.querySelector("button").onclick = () => {
    row.remove();
    $("train").value = "off";
    syncList();
    invalidate();
    showCoverage();
  };
  $("winList").append(row);
  syncList();
  invalidate();
  showCoverage();
}
function clearPicks(picks = null) {
  loadId++;
  bedPicks = picks;
  refreshSources();
  $("bed").disabled = !!picks;
  $("clearBed").hidden = !picks;
  $("pickInfo").textContent = picks
    ? picks.filter(Number.isFinite).length + " / " + n + " seabed picks loaded"
    : "Constant reference time for all traces.";
  invalidate();
  showCoverage();
}
function restoreWindows(config) {
  surfaces=config.surfaces||{};
  showSurfaces();
  $("winList").replaceChildren();
  config.windows.forEach(addWindow);
  for (const id of ["bed", "train", "taps", "damping"])
    $(id).value = config[id];
  $("phaseModel").value = config.phase || "mixed";
  if(!$("train").value)$("train").value="off";
  clearPicks(config.picks);
  invalidate(
    "Window times are inclusive. Traces without full window and filter coverage are excluded.",
  );
}
function resetWindows() {
  setupSurfaces();
  const pad = m >= 48 ? 11 : m >= 24 ? 4 : 0,
    mid = Math.floor(m / 2);
  const windows = [
    { relative: false, start: time(pad), end: time(m - 1 - pad) },
  ];
  if (m >= 24) {
    windows[0].end = time(mid - 1 - (m >= 128 ? Math.min(20, Math.floor(m / 10)) : 0));
    windows.push({ relative: false, start: time(mid), end: time(m - 1 - pad) });
  }
  restoreWindows({
    windows,
    picks: null,
    bed: t0,
    train: "off",
    taps: "9",
    damping: 1,
  });
  for (const id of ["winList", "bed", "train", "taps", "damping", "phaseModel"])
    $(id).oninput = () => {
      invalidate();
      durationLabel();
      showCoverage();
    };
  $("target").onchange = $("metric").onchange = () => drawWindows(...current());
  $("pickFile").onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    e.target.value = "";
    const id = ++loadId;
    try {
      if (file.size > 2500000) throw Error("Pick file exceeds 2.5 MB.");
      const str = await file.text();
      if (id === loadId) clearPicks(horizon(str, n, keys));
    } catch (err) {
      if (id === loadId)
        invalidate(err.message + " Previous reference retained.");
    }
  };
}
function calculate(restored=null) {
  if(!restored && editing!==$("operatorDialog")) $("train").value="off";
  invalidate("Calculating…");
  try {
    const config = windowSettings(),
      { windows, train } = config;
    const picks = bedPicks || Array(n).fill($("bed").valueAsNumber);
    const radius = train === "off" ? 0 : (Number(config.taps) - 1) / 2;
    const damp = Number(config.damping);
    if (train !== "off" && !(damp >= 0.001 && damp <= 100))
      throw Error("Set damping between 0.001 and 100%.");
    const ranges = windows.map((win, i) => {
      if (
        !Number.isFinite(win.start) ||
        !Number.isFinite(win.end) ||
        (win.surface!=="between" && win.end <= win.start)
      )
        throw Error("W" + (i + 1) + " needs a start and a later end.");
      if(win.surface){
        for(const id of win.surface==="between"?["h1","h2"]:[win.surface]){
          if(!surfaces[id])throw Error("W"+(i+1)+" needs "+id.toUpperCase()+" picks.");
        }
      }
      const v = bounds(win, picks, n, m, t0, dt, s, radius, surfaces);
      if(surveyAudit)v.forEach((g,j)=>{if(surveyAudit.excluded[j])v[j]=null});
      if (!v.some(Boolean))
        throw Error(
          "W" +
            (i + 1) +
            " has no complete traces. Check the reference, times, shift and filter margin of " +
            fmt(radius * dt) +
            " ms.",
        );
      return v;
    });
    const fit = (i) =>
      matchFit(A, B, ranges[i], s, radius, damp, config.phase);
    const shared = train === "each" || train === "off" ? null : (restored || fit(+train));
    const results = ranges.map((g, i) => {
      const operator = train === "each" ? fit(i) : shared;
      return {
        operator,
        ranges: g,
        ...evaluateWindow(A, B, g, s, operator?.coefficients, metrics),
      };
    });
    winResult = { config, results, shift: s };
    $("winOutput").hidden = false;
    $("winMessage").textContent =
      "Calculated " +
      windows.length +
      " window(s). " +
      (shared
        ? "W" +
          (+train + 1) +
          " trained the filter. Review performance on a separate interval."
        : train === "each"
          ? "Each filter was evaluated on its training interval."
          : "No filter applied.");
    if(view==="windows")drawWindows(...current());
  } catch (e) {
    invalidate(e.message);
  }
}
function drawWindows(r, c) {
  $("winShift").textContent =
    "Monitor shift " + fmt(s * dt) + " ms · Set shift in Sections";
  if (!winResult) return;
  const i = +$("target").value,
    q = $("metric").selectedIndex;
  const def = winResult.config.windows[i];
  $("winShift").textContent =
    "W" +
    (i + 1) +
    " · " +
    (referenceLabel(def)+(def.relative||def.surface?" offsets ":" ")) +
    def.start +
    " to " +
    def.end +
    " ms · Shift " +
    fmt(s * dt) +
    " ms";
  const { operator, rows, ranges, pooled } = winResult.results[i];
  const { lines, il, xl, volume } = grid;
  const vals = rows
    .flatMap((row) => (row ? [row[0][q], row[1][q]] : []))
    .filter(Number.isFinite);
  const lo = vals.length ? Math.min(...vals) : 0,
    hi = vals.length ? Math.max(...vals) : 1;
  $("winMin").textContent = lo.toPrecision(5);
  $("winMax").textContent = hi.toPrecision(5);
  $("winScale").style.background =
    hi === lo
      ? ramps[0][2]
      : "linear-gradient(90deg," + ramps[0].join(",") + ")";
  $("matched").hidden = $("wave").hidden = !operator;
  $("pairMaps").classList.toggle("single", !operator);
  for (let side = 0; side <= (operator ? 1 : 0); side++) {
    $(side ? "postTitle" : "preTitle").textContent =
      (side ? "Matched" : "Before filtering") +
      " · Pooled " +
      titles[q] +
      " " +
      display(pooled[side][q], q);
    raster(
      $(side ? "postMap" : "preMap"),
      il.length,
      xl.length,
      (y, x) => {
        const v = rows[lines[y][x]]?.[side][q];
        return Number.isFinite(v)
          ? color(hi === lo ? 0.5 : (v - lo) / (hi - lo))
          : null;
      },
      c,
      r,
      xl,
      volume ? il : [""],
    );
  }
  $("coverage").textContent =
    rows.filter(Boolean).length +
    " / " +
    n +
    " complete · Blank = undefined or excluded";
  $("bin").textContent =
    (keys[k] ? "IL/XL " + keys[k] : "Trace " + (k + 1)) +
    " · " +
    (ranges[k]
      ? ranges[k].map((j) => fmt(time(j))).join("–") +
        " ms · " +
        display(rows[k][0][q], q) +
        (operator ? " → " + display(rows[k][1][q], q) : "")
      : "Outside coverage");
  if (operator) {
    const v = operator.coefficients,
      half = (v.length - 1) / 2;
    plotResponse(v, "ampPlot", "phasePlot");
    $("fitInfo").textContent =
      operator.count +
      " samples · " +
      v.length +
      " taps · " +
      winResult.config.phase +
      " · peak |coefficient| " +
      Math.max(...v.map(Math.abs)).toPrecision(5);
    drawWavelet("impulse",v);
  }
}
function exportFilter() {
  const i = +$("target").value,
    { config, results, shift } = winResult;
  const fit = config.train === "each" ? i : +config.train,
    v = results[i].operator.coefficients;
  download(
    "operator-W" + (fit + 1) + ".csv",
    [
      "Training window,Lag ms,Coefficient,Monitor shift ms,Damping percent",
      ...v.map((a, p) =>
        [
          fit + 1,
          (p - (v.length - 1) / 2) * dt,
          a,
          shift * dt,
          config.damping,
        ].join(","),
      ),
    ].join("\n"),
    "text/csv",
  );
}
function exportWindows() {
  const { config, results, shift } = winResult;
  const csv = [
    [
      "Window",
      "Reference",
      "From ms",
      "To ms",
      "Trace",
      "Inline",
      "Crossline",
      "Seabed ms",
      "First ms",
      "Last ms",
      "Shift ms",
      "Training window",
      ...titles.map((t) => "Before " + t),
      ...titles.map((t) => "Matched " + t),
      "H1 ms","H2 ms",
    ].join(","),
  ];
  results.forEach(({ ranges, rows, operator }, i) => {
    const win = config.windows[i];
    rows.forEach((row, j) => {
      const pos = keys[j] ? keys[j].split("/") : ["", ""];
      csv.push(
        [
          i + 1,
          referenceLabel(win),
          win.start,
          win.end,
          j + 1,
          ...pos,
          win.relative ? (config.picks ? config.picks[j] : +config.bed) : "",
          ...(ranges[j] ? ranges[j].map(time) : ["", ""]),
          shift * dt,
          operator ? (config.train === "each" ? i + 1 : +config.train + 1) : "",
          ...(row ? row[0] : Array(4).fill("")),
          ...(row && operator ? row[1] : Array(4).fill("")),
          config.surfaces?.h1?.times[j],config.surfaces?.h2?.times[j],
        ]
          .map((x) => (typeof x === "number" && !isFinite(x) ? "" : x))
          .join(","),
      );
    });
  });
  download("window-maps.csv", csv.join("\n"), "text/csv");
}

let editing = null,
  priorSetup;
function durationLabel() {
  const half = (+$("taps").value - 1) / 2;
  $("duration").textContent =
    "Lag ±" + fmt(half * dt) + " ms · " + fmt(500 / dt) + " Hz Nyquist";
}
function openSetup(id) {
  priorSetup = {
    config: windowSettings(),
    target: $("target").selectedIndex,
    result: winResult,
    message: $("winMessage").textContent,
  };
  editing = $(id);
  editing.querySelector(".feedback").textContent = "";
  $("preview").hidden = true;
  durationLabel();
  editing.oncancel = (e) => {
    e.preventDefault();
    cancelSetup();
  };
  showSurfaces();
  showCoverage();
  editing.showModal();
  if (id === "operatorDialog") startMatch();
}
function cancelSetup() {
  clearTimeout(fitTimer);
  editing.close();
  editing = null;
  restoreWindows(priorSetup.config);
  $("target").selectedIndex = priorSetup.target;
  winResult = priorSetup.result;
  $("winMessage").textContent = priorSetup.message;
  $("winOutput").hidden = !winResult;
  priorSetup = null;
  draw();
}
function applySetup() {
  clearTimeout(fitTimer);
  if(editing===$("operatorDialog")){
    if(!checkGate())return;
    if(!winResult)calculate();
  } else {
    $("train").value="off";
    calculate();
  }
  if (!winResult) return;
  editing.close();
  editing = null;
  priorSetup = null;
  draw();
}
function previewFilter() {
  clearTimeout(fitTimer);
  if(!checkGate())return;
  calculate();
  if (winResult) renderPreview();
}
function renderPreview() {
  if(winResult.config.train==="off"){
    editing.querySelector(".feedback").textContent="Matching is off.";
    return;
  }
  const i = +$("train").value,
    op = winResult.results[i].operator;
  if (!op) {
    editing.querySelector(".feedback").textContent = "Matching is off.";
    return;
  }
  editing.querySelector(".feedback").textContent = "";
  $("preview").hidden = false;
  $("previewLabel").textContent =
    "Training window W" +
    (winResult.config.train === "each" ? i + 1 : +winResult.config.train + 1) +
    " · " +
    op.count +
    " samples";
  plotResponse(op.coefficients, "previewAmp", "previewPhase");
  matchPlots(op,i);
  const warnings=auditRows().filter(row=>row.role.overlap);
  if(warnings.length)$("previewLabel").textContent+=" · Shared FIR support with "+warnings.map(row=>"W"+row.window).join(", ");
}
function saveResponse() {
  const result = winResult.results[+$("target").value],
    training =
      winResult.config.train === "each"
        ? +$("target").value
        : +winResult.config.train;
  const values = operatorSpectrum(result.operator.coefficients, dt);
  download(
    "response-W" + (training + 1) + ".csv",
    [
      "Training window,Frequency Hz,Amplitude gain,Phase degrees,Separate shift ms",
      ...values.map((row) => [training + 1, ...row, s * dt].join(",")),
    ].join("\n"),
    "text/csv",
  );
}
function plotResponse(v, amp, phase) {
  const points = operatorSpectrum(v, dt);
  for (const q of [1, 2]) {
    const [c, w, H] = context($(q === 1 ? amp : phase));
    const W = w - 79,
      height = H - 55,
      nyq = 500 / dt;
    const lower = q === 1 ? 0 : -180,
      upper = q === 1 ? Math.max(1.1, ...points.map((p) => p[1] * 1.05)) : 180;
    const y = (a) => 13 + ((upper - a) / (upper - lower)) * height;
    const X = (f) => 49 + (f / nyq) * W;
    c.textAlign = "right";
    for (let i = 0; i <= 4; i++) {
      const value = lower + ((upper - lower) * i) / 4;
      line(
        c,
        [
          [49, y(value)],
          [49 + W, y(value)],
        ],
        "#334155",
      );
      c.fillText(
        q === 1 ? +value.toPrecision(3) : value + "°",
        44,
        y(value) + 4,
        42,
      );
    }
    c.textAlign = "center";
    const ticks = W < 350 ? 3 : 5;
    for (let i = 0; i <= ticks; i++) {
      const hz = (nyq * i) / ticks;
      line(
        c,
        [
          [X(hz), 13],
          [X(hz), 13 + height],
        ],
        "#26354a",
      );
      c.fillText(+hz.toPrecision(4), X(hz), H - 22, 50);
    }
    c.fillText("Frequency (Hz)", w / 2, H - 4);
    let prior = null;
    c.strokeStyle = q === 1 ? colors[0] : colors[1];
    c.lineWidth = 2;
    c.beginPath();
    for (const p of points) {
      if (p[q] === null) {
        prior = null;
        continue;
      }
      if (prior === null || (q === 2 && Math.abs(prior - p[q]) > 180))
        c.moveTo(X(p[0]), y(p[q]));
      else c.lineTo(X(p[0]), y(p[q]));
      prior = p[q];
    }
    c.stroke();
  }
}


let fitTimer;
function checkGate(){
  if(!$("train").value){
    invalidate("Select a calculation window before deriving an operator.");
    return false;
  }
  return true;
}
function startMatch(){
  const sel=$("train");
  sel.value="";
  $("autoFit").checked=true;
  function refreshGate(){
    const w=windowSettings().windows[Number(sel.value)];
    for(const [id,key] of [["calcStart","start"],["calcEnd","end"]]){
      $(id).disabled=!sel.value||sel.value==="off";
      $(id).value=$(id).disabled?"":w[key];
    }
    $("calcRef").textContent=!sel.value||!w?"":referenceLabel(w)+(w.relative||w.surface?" offsets":" time");
  }
  function changed(e){
    clearTimeout(fitTimer);
    if(e?.target===sel)refreshGate();
    if(e?.target===$("calcStart")||e?.target===$("calcEnd")){
      const row=$("winList").children[+sel.value];
      row.querySelector(e.target===$("calcStart")?".from":".to").value=e.target.value;
    }
    $("methodHelp").textContent=({
      mixed:"Damped least squares using the monitor autocorrelation matrix and baseline–monitor cross-correlation.",
      symmetric:"Even-symmetric Wiener filter for amplitude shaping without a time delay.",
      lag:"Strongest absolute normalized correlation within the lag range, followed by signed gain. Positive lag delays the monitor.",
      hilbert:"Fit direct and windowed Hilbert components jointly for approximate constant phase rotation and gain.",
      gain:"Fit one signed scale factor without a delay. Taps set the correlation diagnostic range."
    })[$("phaseModel").value];
    invalidate();
    durationLabel();
    if(sel.value && sel.value!=="off" && $("autoFit").checked)
      fitTimer=setTimeout(previewFilter,300);
  }
  $("operatorDialog").oninput=changed;
  refreshGate();
  changed();
}
function matchPlots(op,index){
  const v=op.coefficients,r=(v.length-1)/2;
  const num=x=>Number.isFinite(x)?+x.toPrecision(5):"—";
  $("previewLabel").textContent+=" · Peak |XCOR| at "+fmt((op.best-r)*dt)+" ms, r = "+num(op.xc[op.best])+" · Separate shift "+fmt(s*dt)+" ms";
  $("matchRead").textContent="Hover over a plot to inspect values.";
  const spectrum=operatorSpectrum(v,dt);
  for(const id of ["previewAmp","previewPhase"]){
    $(id).onpointermove=e=>{
      const [f,g,p]=spectrum[Math.round(512*clamp((e.offsetX-49)/(e.currentTarget.clientWidth-79),0,1))];
      $("matchRead").textContent=num(f)+" Hz   ·   Gain "+num(g)+"   ·   Phase "+num(p)+"°";
    };
  }
  drawWavelet("wavePreview",v);
  {
    const id="corrPreview";
    const [c,w,H]=context($(id)),scale=1;
    const x=i=>42+(w-59)*(i+.5)/v.length,y=a=>12+(H-40)*(1-a/scale)/2;
    c.textAlign="right";
    for(const z of [-scale,0,scale]){
      line(c,[[42,y(z)],[w-17,y(z)]],"#52677c");
      c.fillText(num(z),38,y(z)+4,36);
    }
    c.textAlign="center";
    v.forEach((a,i)=>{
      if((i-r)%Math.max(1,Math.ceil(48*v.length/(w-59)))===0)c.fillText(fmt((i-r)*dt),x(i),H-9);
    });
    [op.ac,op.xc].forEach((values,q)=>{
      line(c,values.map((z,i)=>[x(i),y(z)]),colors[1-q],2);
      values.forEach((z,i)=>{c.fillStyle=colors[1-q];c.fillRect(x(i)-2,y(z)-2,4,4)});
    });
    $(id).onpointermove=e=>{
      const i=clamp(Math.floor((e.offsetX-42)*v.length/(w-59)),0,v.length-1);
      $("matchRead").textContent=fmt((i-r)*dt)+" ms   ·   Tap "+num(v[i])+"   ·   XCOR "+num(op.xc[i])+"   ·   Auto "+num(op.ac[i]);
    };
  }
  $("matchQC").innerHTML="<table><tr><th>Window</th><th>NRMS % before → after</th><th>Correlation before → after</th></tr>"+
    winResult.results.map(({pooled:[a,b]},i)=>"<tr><td>W"+(i+1)+(index===i?" · calculation":" · comparison")+"</td><td>"+num(a[0])+" → "+num(b[0])+"</td><td>"+num(a[2])+" → "+num(b[2])+"</td></tr>").join("")+"</table>";
}
// Zero-extended sinc reconstruction for display only.
function waveletAt(taps,t){
  let value=0;
  for(let j=0;j<taps.length;j++){
    const a=Math.PI*(t-j);
    value+=taps[j]*(a===0?1:Math.sin(a)/a);
  }
  return value;
}
function drawWavelet(id,v){
  const el=$(id),[c,w,H]=context(el),r=(v.length-1)/2;
  const span=Math.max(2,r+1),left=54,W=w-left-22,mid=(H-23)/2;
  const x=t=>left+W*(t+span)/(2*span);
  const count=Math.max(256,Math.ceil(W*2));
  const curve=Array.from({length:count+1},(_,i)=>{
    const t=span*(2*i/count-1);
    return [x(t),waveletAt(v,r+t)];
  });
  const peak=Math.max(...curve.map(p=>Math.abs(p[1])),...v.map(Math.abs))||1;
  const y=a=>mid-(mid-12)*a/peak;
  c.textAlign="right";
  for(const a of [-peak,0,peak]){
    line(c,[[left,y(a)],[left+W,y(a)]],a?"#33495f":"#92adc2");
    c.fillText(+a.toPrecision(4),left-6,y(a)+4,45);
  }
  c.textAlign="center";
  const step=Math.max(1,Math.ceil(2*span*54/W));
  for(let t=0;t<=span;t+=step)for(const u of t?[-t,t]:[0]){
    line(c,[[x(u),5],[x(u),2*mid-3]],u?"#263d53":"#8ea9bf");
    c.fillText(fmt(u*dt),x(u),H-7,42);
  }
  for(const pos of [true,false]){
    c.save();c.beginPath();c.rect(left,pos?0:mid,W,mid);c.clip();
    c.beginPath();c.moveTo(left,mid);
    for(const [px,a] of curve)c.lineTo(px,y(a));
    c.lineTo(left+W,mid);c.closePath();
    c.fillStyle=pos?"#29c9b5":"#ff9956";c.fill();
    c.strokeStyle=pos?"#8fffe4":"#ffcf98";c.lineWidth=2;
    c.beginPath();for(const [px,a] of curve)c.lineTo(px,y(a));c.stroke();c.restore();
  }
  v.forEach((a,j)=>{
    c.beginPath();c.arc(x(j-r),y(a),2.7,0,2*Math.PI);
    c.fillStyle="#102032";c.fill();c.strokeStyle="#effaff";c.lineWidth=1;c.stroke();
  });
  el.onpointermove=e=>{
    const t=clamp(((e.offsetX-left)/W*2-1)*span,-span,span);
    const msg="Time "+(t*dt).toFixed(2)+" ms   ·   Interpolated amplitude "+waveletAt(v,r+t).toPrecision(5);
    if(id==="wavePreview")$("matchRead").textContent=msg;
    else el.title=msg;
  };
}
