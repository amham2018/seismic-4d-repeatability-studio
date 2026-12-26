const releaseVersion=document.querySelector(".release").textContent.match(/v([0-9.]+)/)[1];
let gateStart,gateEnd,alignment=null;
const $ = (id) => document.getElementById(id),
  colors = ["#51dfbf", "#ffb56a", "#b19aff", "#67baff"],
  titles = ["NRMS (%)", "Predictability (%)", "Correlation", "RMS ratio (M/B)"],
  plots = [...document.querySelectorAll(".plots canvas")];
$("cards").innerHTML = titles
  .map(
    (s, i) =>
      "<article><div><small>" +
      s +
      '</small><b></b></div><canvas title="' +
      s +
      ' by trace"></canvas></article>',
  )
  .join("");
let view = "sections",
  zoomed = false,
  keys = [],
  sourceInfo = "",
  raw = [],
  before = [],
  page = 0,
  threshold = 40,
  worker;
let A, B, n, m, dt, t0, peak, k, l, h, s, stats, total;
const time = (j) => t0 + j * dt,
  clamp = (x, a, b) => Math.min(b, Math.max(a, x)),
  fmt = (x) => +x.toFixed(5);
let activeModel=null, surveyAudit=null;
function loadPair(a, b, d, t, name, model = null, surfaces = null, audit = null) {
  surveyAudit=audit;
  activeModel=model;
  alignment=null;
  $("bulkLimit").value=10;
  zoomed = false;
  $("notes").value = "";
  $("printed").textContent = "";
  $("only").checked = false;
  clearInterpretation();
  A = a;
  B = b;
  n = A[0].length;
  m = A.length;
  dt = d;
  t0 = t;
  peak = 0;
  for (let row of A) for (let v of row) peak = Math.max(peak, Math.abs(v));
  peak = peak * 0.75 || 1;
  $("name").textContent =
    name +
    "   ·   " +
    n +
    " traces   ·   " +
    m +
    " samples   ·   " +
    dt +
    " ms interval";
  $("source").textContent = model ? "Synthetic demo" : "Local CSV";
  $("trace").value = Math.ceil(n / 2);
  $("trace").max = n;
  $("shift").value = 0;
  $("gain").value = 1;
  geometry();
  signatureCache=signatureData=null;
  $("sigGate").replaceChildren();
  $("sigScope").value="all";
  $("sigPhase").value=0;
  $("sigSpan").value=128;
  $("lagRadius").value="4";$("minPeak").value="0.7";
  $("sliceDepth").value="50";
  $("timeDepth").value=time(Math.floor(m/2));
  station.reset();
  resetLab();
  resetWindows();
  if(surfaces)configureModelWindows(surfaces,model.kind==="gas");
  if(audit?.scanSettings){
    const {radius,cut,attribute}=audit.scanSettings;
    restoreWindows({...windowSettings(),windows:[{relative:false,start:t0,end:time(m-1)}]});
    $("lagRadius").value=radius;$("minPeak").value=cut;$("attribute").value=attribute;
  }
  const demoInfo=model&&demoEntry(model);
  if(demoInfo)$("attribute").value=demoInfo.attr;
  projectName = name;
  if (grid.volume)
    $("trace").value =
      1 +
      grid.lines[Math.floor(grid.il.length / 2)][
        Math.floor(grid.xl.length / 2)
      ];
  if(model?.pattern){
    // Put the initial probe on the strongest part of the modeled footprint.
    const {nx,ny}=shape(model);
    let best=-1;
    for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
      const x=i/nx,y=j/ny;
      const score=targetWeight(model,x,y)-.001*((x-.5)**2+(y-.5)**2);
      if(score>best){best=score;$("trace").value=j*nx+i+1}
    }
  }else if(model?.kind==="north"&&model.demoId){
    $("trace").value=Math.round(model.cy*.48)*80+Math.round(model.cx*.80)+1;
  }
  full();
  show("lab");
}
function full() {
  $("start").value = t0;
  $("end").value = time(m - 1);
  update();
}
function metrics(a, b, c, d) {
  let x = Math.sqrt(a),
    y = Math.sqrt(b),
    r = x && y ? clamp(c / x / y, -1, 1) : NaN;
  return [
    x + y ? (200 * Math.sqrt(d)) / (x + y) : NaN,
    100 * r * r,
    r,
    x ? y / x : NaN,
  ];
}
function update() {
  k = clamp(Math.round(+$("trace").value), 1, n) - 1;
  $("trace").value = k + 1;
  l = clamp(Math.round(($("start").value - t0) / dt), 0, m - 2);
  h = clamp(Math.round(($("end").value - t0) / dt), l + 1, m - 1);
  if(gateStart!==l||gateEnd!==h)alignment=null;
  gateStart=l;gateEnd=h;
  s = clamp(Math.round($("shift").value * 1), l - m + 2, h - 1);
  l = Math.max(l, s);
  h = Math.min(h, m - 1 + s);
  $("shift").value = s;
  if (winResult && winResult.shift !== s) {
    invalidate("Shift changed. Reopen 4D analysis to calculate raw maps. Refit the operator before using matched results.");
    if(view==="windows")calculate();
  }
  $("start").value = time(gateStart);
  $("end").value = time(gateEnd);
  const range="Overlap "+fmt(time(l))+" – "+fmt(time(h))+" ms · "+(h-l+1)+" samples";
  $("bulkInfo").textContent=range+(alignment?
    "   |   Search ±"+alignment.limit+" samples · peak r "+shortNum(alignment.peak)+
    (alignment.reason?" · "+alignment.reason+" — shift unchanged":" · applied "+fmt(s*dt)+" ms"):"");
  $("offset").textContent = (s > 0 ? "+" : "") + fmt(s * dt) + " ms shift";
  raw = [];
  let original = [0, 0, 0, 0];
  stats = [];
  let sums = [0, 0, 0, 0];
  for (let i = 0; i < n; i++) {
    if(surveyAudit?.excluded[i]){
      raw.push(Array(4).fill(NaN));stats.push(Array(4).fill(NaN));continue;
    }
    let a = 0,
      b = 0,
      c = 0,
      d = 0;
    for (let j = l; j <= h; j++) {
      let x = A[j][i],
        y = B[j - s][i];
      a += x * x;
      b += y * y;
      c += x * y;
      d += (x - y) ** 2;
    }
    let bb = 0,
      cc = 0,
      dd = 0;
    for (let j = l; j <= h; j++) {
      let x = A[j][i],
        y = B[j][i];
      bb += y * y;
      cc += x * y;
      dd += (x - y) ** 2;
    }
    raw.push(metrics(a, bb, cc, dd));
    [a, bb, cc, dd].forEach((v, q) => (original[q] += v));
    stats.push(metrics(a, b, c, d));
    [a, b, c, d].forEach((v, q) => (sums[q] += v));
  }
  before = metrics(...original);
  total = metrics(...sums);
  page = 0;
  draw();
}
function readBulkLimit(){
  const limit=clamp(Math.round(+$("bulkLimit").value||10),1,50);
  $("bulkLimit").value=limit;
  return limit;
}
function align(){
  alignment=bulkAlignment(A,B,gateStart,gateEnd,readBulkLimit(),surveyAudit?.excluded);
  if(!alignment.reason)$("shift").value=alignment.shift;
  update();
}
function context(el) {
  let w = el.clientWidth,
    h = el.clientHeight;
  el.width = 2 * w;
  el.height = 2 * h;
  let c = el.getContext("2d");
  c.scale(2, 2);
  c.fillStyle = "#a8b7c9";
  c.font = "11px monospace";
  return [c, w, h];
}
function line(c, points, color, width = 1) {
  c.beginPath();
  points.forEach(([x, y]) => c.lineTo(x, y));
  c.strokeStyle = color;
  c.lineWidth = width;
  c.stroke();
}
function draw() {
  const [r, col] = current();
  if (view === "windows") drawWindows(r, col);
  if (view === "lab") renderLab(r,col);

  if(view==="signatures")drawSignatures();
  if (view === "frequency") frequency();
  refresh();
  $("zoom").textContent = zoomed ? "Show full section" : "Zoom to gate";

  document.querySelectorAll("article").forEach((el, q) => {
    el.querySelector("b").textContent = Number.isFinite(total[q])
      ? total[q].toFixed(q < 2 ? 1 : 3)
      : "—";
    let [c, w, H] = context(el.querySelector("canvas")),
      v = stats.map((a) => a[q]),
      min = Infinity,
      max = -Infinity;
    for (let a of v)
      if (isFinite(a)) {
        min = Math.min(min, a);
        max = Math.max(max, a);
      }
    line(
      c,
      v.map((a, i) => [
        (i * w) / (n - 1),
        isFinite(a) ? H - 5 - ((H - 10) * (a - min)) / (max - min || 1) : H,
      ]),
      getComputedStyle(el).getPropertyValue("--spark").trim() || colors[q],
      1.5,
    );
  });
  let g = +$("gain").value,
    p = $("palette").selectedIndex;
  $("factor").value = g.toFixed(1) + "×";
  document.querySelector(".scale").style.background = [
    "linear-gradient(90deg,#1646ac,#fff,#ce293c)",
    "linear-gradient(90deg,black,white)",
    "linear-gradient(90deg,#ce293c,#fff,#1646ac)",
  ][p];
  if (view !== "sections") return;
  plots.forEach((el, q) => {
    const n = indices.length;
    if(el.parentElement.hidden)return;
    let [c, W, H] = context(el),
      w = W - 52,
      hgt = H - 36,
      tmp = document.createElement("canvas");
    tmp.width = n;
    tmp.height = m;
    let ctx = tmp.getContext("2d"),
      img = ctx.createImageData(n, m),
      data = img.data;
    for (let j = 0; j < m; j++)
      for (let i = 0; i < n; i++) {
        let y = B[j - s]?.[indices[i]],
          a = A[j][indices[i]],
          v = clamp(((q === 0 ? a : q === 1 ? y : y - a) * g) / peak, -1, 1),
          idx = 4 * (j * n + i);
        if (!isFinite(v)) continue;
        let t = Math.abs(v),
          rgb = (p === 2 ? v < 0 : v > 0) ? [198, 30, 49] : [15, 63, 165];
        for (let u = 0; u < 3; u++)
          data[idx + u] = p === 1 ? 127 * (1 + v) : 249 + (rgb[u] - 249) * t;
        data[idx + 3] = 255;
      }
    ctx.putImageData(img, 0, 0);
    let top = zoomed ? l : 0,
      bottom = zoomed ? h : m - 1;
    c.drawImage(tmp, 0, top, n, bottom - top + 1, 43, 23, w, hgt);
    c.textAlign = "right";
    for (let i = 0; i <= Math.min(5, bottom - top); i++) {
      let j =
        top + Math.round((i * (bottom - top)) / Math.min(5, bottom - top));
      c.fillText(fmt(time(j)), 38, 26 + ((j - top) * hgt) / (bottom - top), 37);
    }
    c.fillText("ms", 37, 12);
    c.textAlign = "center";
    for (let i = 0; i <= Math.min(4, n - 1); i++) {
      let x = Math.round((i * (n - 1)) / Math.min(4, n - 1));
      c.fillText(
        grid.volume ? grid.pairs[indices[x]][1 - axis] : x + 1,
        43 + ((x + 0.5) * w) / n,
        12,
      );
    }
    if (!zoomed) {
      c.fillStyle = "#09132688";
      c.fillRect(43, 23, w, (l * hgt) / m);
      c.fillRect(43, 23 + ((h + 1) * hgt) / m, w, ((m - h - 1) * hgt) / m);
    }
    let x = 43 + ((indices.indexOf(k) + 0.5) * w) / n;
    line(
      c,
      [
        [x, 23],
        [x, 23 + hgt],
      ],
      "#152636",
      3,
    );
    line(
      c,
      [
        [x, 23],
        [x, 23 + hgt],
      ],
      colors[0],
      1.4,
    );
    overlayPicks(c,w,hgt,top,bottom);
  });
  let [c, w, H] = context($("curve"));
  for (let i = 0; i <= 6; i++) {
    let x = 35 + ((w - 70) * i) / 6;
    line(
      c,
      [
        [x, 10],
        [x, H - 30],
      ],
      "#293340",
    );
    c.textAlign = "center";
    c.fillText(
      fmt(time(Math.round(l + ((h - l) * i) / 6))) + " ms",
      x,
      H - 10,
      Math.min(68, w / 7),
    );
  }
  line(
    c,
    [
      [35, H / 2 - 10],
      [w - 35, H / 2 - 10],
    ],
    "#516176",
  );
  let series = [[], [], []],
    scale = 0;
  for (let j = l; j <= h; j++) {
    let a = A[j][k],
      b = B[j - s][k];
    [a, b, b - a].forEach((v, i) => {
      scale = Math.max(scale, Math.abs(v));
      series[i].push(v);
    });
  }
  series.forEach((arr, i) =>
    line(
      c,
      arr.map((v, j) => [
        35 + (j * (w - 70)) / (h - l),
        H / 2 - 10 - (v * (H / 2 - 23)) / (scale || 1),
      ]),
      colors[i],
      1.5,
    ),
  );
}
const display = (v, q) => (Number.isFinite(v) ? v.toFixed(q < 2 ? 2 : 4) : "—");
function issue(a,i) {
  if(surveyAudit?.excluded[i])return surveyAudit.reasons[i];
  if (!Number.isFinite(a[2])) return "Missing energy";
  if (a[2] < 0) return "Negative correlation";
  return a[0] > threshold ? "High NRMS" : "";
}
function show(id) {
  if(id!=="sections"){
    $("sections").classList.remove("expanded");
    $("expand").textContent="Focus mode";
    togglePick(false);
  }
  if(view!==id) document.querySelector("main").scrollTop=0;
  station.stop();
  view = id;
  for (const b of document.querySelectorAll("nav button")) {
    const active = b.dataset.view === id;
    b.setAttribute("aria-pressed", active);
    $(b.dataset.view).hidden = !active;
  }
  if (A) {
    if ((id === "windows" || id === "lab" || id==="signatures") && !winResult) calculate();
    draw();
  }
}
document
  .querySelectorAll("nav button")
  .forEach((b) => (b.onclick = () => show(b.dataset.view)));
function resetQC() {
  alignment=null;
  $("bulkLimit").value=10;
  zoomed = false;
  $("shift").value = 0;
  full();
}
function refresh() {
  const flagged = stats.filter(issue).length;
  $("summary").textContent =
    flagged +
    " / " +
    n +
    " flagged  ·  " +
    fmt(time(l)) +
    "–" +
    fmt(time(h)) +
    " ms  ·  Shift " +
    fmt(s * dt) +
    " ms";
  $("summary").title = sourceInfo;
  updateDesktop(flagged);
  if (view === "quality") {
    let ids = stats
      .map((_, i) => i)
      .filter((i) => !$("only").checked || issue(stats[i],i));
    const order = $("sort").selectedIndex;
    if (order !== 1)
      ids.sort((a, b) =>
        order === 0
          ? (stats[b][0] || 0) - (stats[a][0] || 0)
          : (stats[a][2] || 0) - (stats[b][2] || 0),
      );
    const pages = Math.max(1, Math.ceil(ids.length / 50));
    page = clamp(page, 0, pages - 1);
    $("prev").disabled = page === 0;
    $("next").disabled = page === pages - 1;
    $("page").textContent = page + 1 + " / " + pages;
    $("count").textContent = ids.length + " traces";
    $("rows").innerHTML =
      ids
        .slice(page * 50, page * 50 + 50)
        .map(
          (i) =>
            '<tr><td><button onclick="pick(' +
            i +
            ')">' +
            (i + 1) +
            " ↗</button></td><td>" +
            (keys[i] || "—") +
            "</td><td>" +
            display(raw[i][0], 0) +
            "</td>" +
            stats[i].map((v, q) => "<td>" + display(v, q) + "</td>").join("") +
            '<td class="' +
            (issue(stats[i],i) ? "warn" : "ok") +
            '">' +
            (issue(stats[i],i) || "Clear") +
            "</td></tr>",
        )
        .join("") || '<tr><td colspan="8">No traces meet the filter.</td></tr>';
  }
  if (view === "report") {
    $("reportGates").replaceChildren();
    if(winResult){
      renderAudit(-1);
      const heading=document.createElement("h2");
      heading.textContent="Window validation  ·  "+$("filterLabel").textContent;
      const note=document.createElement("p");
      note.textContent=$("auditNote").textContent;
      $("reportGates").append(heading,$("gateTable").firstElementChild.cloneNode(true),note);
    }
    $("details").textContent =
      "Strata v"+releaseVersion+" · "+$("bulkInfo").textContent+"\n"+
      $("name").textContent +
      "\n" +
      sourceInfo +
      "\n" +
      $("summary").textContent +
      " · Review threshold " +
      threshold +
      "% NRMS";
    $("compare").innerHTML =
      "<tr><th>Same gate</th>" +
      titles.map((t) => "<th>" + t + "</th>").join("") +
      "</tr>" +
      [before, total]
        .map(
          (a, i) =>
            "<tr><td>" +
            (i ? "Applied shift" : "Unshifted") +
            "</td>" +
            a.map((v, q) => "<td>" + display(v, q) + "</td>").join("") +
            "</tr>",
        )
        .join("");
    $("review").textContent =
      stats.filter((a) => !isFinite(a[2])).length +
      " traces with missing energy · " +
      stats.filter((a) => a[2] < 0).length +
      " with negative correlation. Verify geometry and timing before interpreting changes.";
  }
}
function pick(i) {
  $("trace").value = i + 1;
  show("sections");
  update();
  $("curve").scrollIntoView({ block: "center" });
}
$("limit").onchange = () => {
  threshold = clamp(+$("limit").value, 0, 200);
  $("limit").value = threshold;
  page = 0;
  refresh();
};
for (const id of ["only", "sort"])
  $(id).onchange = () => {
    page = 0;
    refresh();
  };
$("prev").onclick = () => {
  page--;
  refresh();
};
$("next").onclick = () => {
  page++;
  refresh();
};
$("notes").oninput = () => ($("printed").textContent = $("notes").value);
for (const el of plots) {
  el.onpointermove = (e) => {
    const i = traceAt(e);
    const top = zoomed ? l : 0,
      end = zoomed ? h : m - 1;
    const j = clamp(
      top +
        Math.floor(
          ((e.offsetY - 23) * (end - top + 1)) / (el.clientHeight - 36),
        ),
      top,
      end,
    );
    const a = A[j][i],
      b = B[j - s]?.[i];
    $("cursor").textContent =
      "Trace " +
      (i + 1) +
      (keys[i] ? " · IL/XL " + keys[i] : "") +
      "   |   " +
      fmt(time(j)) +
      " ms   |   B " +
      a.toPrecision(4) +
      "   M " +
      (b?.toPrecision(4) ?? "—") +
      "   Δ " +
      (isFinite(b) ? (b - a).toPrecision(4) : "—");
  };
}
function download(name, content, type) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([content], { type }));
  a.download = "strata-" + name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
function save() {
  const header = [
    "Trace",
    "IL/XL",
    "Start ms",
    "End ms",
    "Shift ms",
    "Threshold %",
    "Review",
    ...titles.map((t) => "Unshifted " + t),
    ...titles,
  ];
  const rows = [total, ...stats].map((a, i) =>
    [
      i || "All",
      i && keys[i - 1] ? "IL " + keys[i - 1] : "",
      time(l),
      time(h),
      s * dt,
      threshold,
      i ? issue(a,i-1) : "",
      ...(i ? raw[i - 1] : before),
      ...a,
    ]
      .map((v) => (typeof v === "number" && !isFinite(v) ? "" : v))
      .join(","),
  );
  download("qc.csv", [header.join(","), ...rows].join("\r\n"), "text/csv");
}
function jsonReport() {
  const report = {
    version: releaseVersion,
    model:activeModel,
    requestedGateMs:[time(gateStart),time(gateEnd)],
    bulkLimitSamples:+$("bulkLimit").value,
    alignment,
    analysis: scienceRecord(),
    inputAudit: auditRecord(),
    registrationConvention:"Positive shift delays monitor. Global gate metrics exclude FIR.",
    wavelet:waveletSettings(),
    created: new Date().toISOString(),
    survey: $("name").textContent,
    sourceInfo,
    intervalMs: dt,
    firstMs: t0,
    gateMs: [time(l), time(h)],
    gateSamples:h-l+1,
    shiftSamples: s,
    threshold,
    notes: $("notes").value,
    metrics: titles,
    before,
    total,
    traces: stats.map((values, i) => ({
      trace: i + 1,
      ilxl: keys[i],
      before: raw[i],
      values,
      flag: issue(values,i),
    })),
  };
  download("report.json", JSON.stringify(report, null, 2), "application/json");
}
function stop() {
  worker?.terminate();
  worker = null;
  $("analyze").disabled = false;
  $("analyze").textContent = "Analyze pair";
}
$("modal").onclose = stop;
function readPair() {
  const files = ["base", "mon"].map((id) => $(id).files[0]);
  const fail = (message) => {
    stop();
    $("error").textContent = message;
  };
  if (files.some((f) => !f)) return fail("Choose both surveys.");
  if (
    !files.every((f) => /\.csv$/i.test(f.name)) &&
    !files.every((f) => /\.se?gy$/i.test(f.name))
  )
    return fail("Use two CSV or two SEG-Y files.");
  if (/\.csv$/i.test(files[0].name) && !$("t0").value)
    return fail("Enter the first sample time.");
  $("error").textContent = "";
  $("analyze").disabled = true;
  $("analyze").textContent = "Reading…";
  try {
    worker = new Worker("reader.js?v="+releaseVersion);
    worker.onerror = () =>
      fail(
        "Reader unavailable. Open the hosted studio or run a local HTTP server.",
      );
    const reviewedXY=$("acceptXY").checked;
    worker.onmessage = ({ data: { a, b, mode, audit, error } }) => {
      if (error) return fail(error);
      stop();
      if((audit.mismatch||audit.unitsMismatch)&&!reviewedXY)
        return fail("CDP coordinates differ at "+audit.mismatch+" bins and units differ at "+audit.unitsMismatch+". Verify registration before overriding.");
      if(horizons.some(item=>item.points.size)||$("notes").value||winResult?.results[0]?.operator){
        if(!confirm("Replace the current interpretation, notes and matching results? Save in Projects to retain them."))return;
      }
      keys = a.keys;
      sourceInfo = a.format + " / " + b.format + " · " + mode;
      $("printed").textContent = "";
      loadPair(a.data, b.data, a.d, a.t, files.map((f) => f.name).join(" / "),null,null,audit);
      $("source").textContent = mode;
      $("modal").close();
    };
    const e=$("engine").selectedIndex;
    if(e && !/\.csv$/i.test(files[0].name))return fail("Select two velocity CSV files.");
    if(e===2 && !(+$("dx").value>0))return fail("Enter positive trace spacing.");
    const range={};
    for(const key of ["first","last","start","end"]){
      const input=$("block-"+key);
      if(input.value!=="")range[key]=input.valueAsNumber;
    }
    worker.postMessage({range,reorder:$("reorder").checked, opt:e?{dz:+$("dz").value,hz:+$("hz").value,dx:e===2?+$("dx").value:0}:null, files, d: +$("dt").value, t: +$("t0").value });
  } catch (e) {
    fail("Open the hosted studio or run a local HTTP server to import files.");
  }
}

plots.forEach(
  (el) =>
    (el.onclick = (e) => {
      if (recordPick(e,el) === false) return;
      $("trace").value = 1 + traceAt(e);
      update();
    }),
);
for (let id of ["trace","shift","start","end","bulkLimit"]) $(id).onchange = () => {
  if(id==="shift"||id==="bulkLimit")alignment=null;
  readBulkLimit();
  update();
};
$("gain").oninput = draw;
$("palette").onchange = draw;
window.onresize = draw;
$("processing").prepend($("controls"));
setupDesktop();
station.init();
setupDelivery();
initLab();
initInterpretation();
initialize();
setupDemoLibrary();
const requestedDemo=new URLSearchParams(location.search).get("demo");
runDemo(catalog.find(item=>item.id===requestedDemo)?.params||preset("north"));
if(requestedDemo==="library")openDemoLibrary();

