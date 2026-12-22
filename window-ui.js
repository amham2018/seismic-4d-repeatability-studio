let bedPicks = null,
  winResult = null,
  loadId = 0;
function invalidate(msg = "Settings changed. Calculate maps to refresh.") {
  winResult = null;
  $("winOutput").hidden = true;
  $("winMessage").textContent = msg;
}
function windowSettings() {
  return {
    windows: [...$("winList").children].map((row) => ({
      relative: row.querySelector("select").selectedIndex === 1,
      start: row.querySelector(".from").valueAsNumber,
      end: row.querySelector(".to").valueAsNumber,
    })),
    bed: $("bed").value,
    picks: bedPicks,
    train: $("train").value,
    taps: $("taps").value,
    damping: $("damping").value,
  };
}
function syncList() {
  const prior = $("train").value;
  $("train").replaceChildren(
    new Option("Off · maps only", "off"),
    new Option("Each window separately", "each"),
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
function addWindow(win = { relative: false, start: time(l), end: time(h) }) {
  if ($("winList").children.length >= 8) {
    $("winMessage").textContent = "Up to eight windows per calculation.";
    return;
  }
  const row = document.createElement("div");
  row.className = "row";
  row.innerHTML =
    '<b></b><select aria-label="Time reference"><option>Absolute ms</option><option>Seabed + ms</option></select><input class="from" type="number" step="any" aria-label="Window start"> to <input class="to" type="number" step="any" aria-label="Window end"><button aria-label="Remove window">×</button>';
  row.querySelector("select").selectedIndex = +win.relative;
  row.querySelector(".from").value = win.start;
  row.querySelector(".to").value = win.end;
  row.querySelector("button").onclick = () => {
    row.remove();
    $("train").value = "off";
    syncList();
    invalidate();
  };
  $("winList").append(row);
  syncList();
  invalidate();
}
function clearPicks(picks = null) {
  loadId++;
  bedPicks = picks;
  $("bed").disabled = !!picks;
  $("clearBed").hidden = !picks;
  $("pickInfo").textContent = picks
    ? picks.filter(Number.isFinite).length + " / " + n + " seabed picks loaded"
    : "Constant reference time for all traces.";
  invalidate();
}
function restoreWindows(config) {
  $("winList").replaceChildren();
  config.windows.forEach(addWindow);
  for (const id of ["bed", "train", "taps", "damping"])
    $(id).value = config[id];
  clearPicks(config.picks);
  invalidate(
    "Window times are inclusive. Traces without full window and filter coverage are excluded.",
  );
}
function resetWindows() {
  const pad = m >= 24 ? 4 : 0,
    mid = Math.floor(m / 2);
  const windows = [
    { relative: false, start: time(pad), end: time(m - 1 - pad) },
  ];
  if (m >= 24) {
    windows[0].end = time(mid - 1);
    windows.push({ relative: false, start: time(mid), end: time(m - 1 - pad) });
  }
  restoreWindows({
    windows,
    picks: null,
    bed: t0,
    train: m >= 24 ? "0" : "off",
    taps: "9",
    damping: 1,
  });
  for (const id of ["winList", "bed", "train", "taps", "damping"])
    $(id).oninput = () => invalidate();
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
function calculate() {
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
        win.end <= win.start
      )
        throw Error("W" + (i + 1) + " needs a start and a later end.");
      const v = bounds(win, picks, n, m, t0, dt, s, radius);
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
    const fit = (i) => estimate(A, B, ranges[i], s, radius, damp);
    const shared = train === "each" || train === "off" ? null : fit(+train);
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
    drawWindows(...current());
  } catch (e) {
    invalidate(e.message);
  }
}
function drawWindows(r, c) {
  $("winShift").textContent =
    "Monitor shift " +
    fmt(s * dt) +
    " ms from Survey map · Independent windows (ms)";
  if (!winResult) return;
  const i = +$("target").value,
    q = $("metric").selectedIndex;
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
    $("fitInfo").textContent =
      operator.count +
      " samples · " +
      v.length +
      " taps · lag in ms · peak |coefficient| " +
      Math.max(...v.map(Math.abs)).toPrecision(5);
    const [ctx, W, H] = context($("impulse")),
      scale = Math.max(...v.map(Math.abs)) || 1;
    line(
      ctx,
      [
        [15, 80],
        [W - 15, 80],
      ],
      "#778598",
    );
    ctx.textAlign = "center";
    v.forEach((a, p) => {
      const x = 15 + ((W - 30) * (p + 0.5)) / v.length;
      line(
        ctx,
        [
          [x, 80],
          [x, 80 - (67 * a) / scale],
        ],
        a >= 0 ? colors[0] : colors[1],
        Math.min(12, (W / v.length) * 0.4),
      );
      if (p % Math.max(1, Math.ceil((v.length * 50) / W)) === 0)
        ctx.fillText(fmt((p - half) * dt), x, H - 15);
    });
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
    ].join(","),
  ];
  results.forEach(({ ranges, rows, operator }, i) => {
    const win = config.windows[i];
    rows.forEach((row, j) => {
      const pos = keys[j] ? keys[j].split("/") : ["", ""];
      csv.push(
        [
          i + 1,
          win.relative ? "Seabed" : "Absolute",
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
        ]
          .map((x) => (typeof x === "number" && !isFinite(x) ? "" : x))
          .join(","),
      );
    });
  });
  download("window-maps.csv", csv.join("\n"), "text/csv");
}
