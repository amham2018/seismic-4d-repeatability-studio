// Work in acquisition order for metrics. Index section views by header pairs.
let grid,
  indices,
  axis = 0,
  projectName;
function geometry() {
  const all = Array.from({ length: n }, (_, i) => i);
  const unique = (v) => [...new Set(v)].sort((a, b) => a - b);
  const pairs = keys.map((x) => x.split("/").map(Number));
  const il = unique(pairs.map((p) => p[0])),
    xl = unique(pairs.map((p) => p[1]));
  const ok =
    keys.length === n &&
    keys.every(Boolean) &&
    new Set(keys).size === n &&
    il.length > 1 &&
    xl.length > 1 &&
    il.length * xl.length === n;
  const lookup = new Map(keys.map((x, i) => [x, i]));
  grid = ok
    ? {
        il,
        xl,
        pairs,
        lines: il.map((y) => xl.map((x) => lookup.get(y + "/" + x))),
      }
    : {
        il: [1],
        xl: all.map((i) => i + 1),
        pairs: all.map((i) => [1, i + 1]),
        lines: [all],
      };
  grid.volume = ok;
  $("slice").max = m - 1;
  $("slice").value = Math.floor(m * 0.56);
  $("direction").selectedIndex = axis = 0;
  $("direction").disabled = !ok;
  $("scope").textContent = ok
    ? il.length +
      " inlines × " +
      xl.length +
      " crosslines · QC covers the full grid"
    : "Trace order · no complete 2D header grid";
}
function current() {
  const { il, xl, pairs, lines } = grid;
  const [y, x] = pairs[k];
  const row = il.indexOf(y),
    col = xl.indexOf(x);
  indices = axis ? lines.map((a) => a[col]) : lines[row];
  const list = axis ? xl : il;
  $("lineNo").max = list.length - 1;
  $("lineNo").value = axis ? col : row;
  $("lineNo").disabled = !grid.volume;
  $("lineLabel").textContent = grid.volume
    ? axis
      ? "XL " + x
      : "IL " + y
    : "Section";
  $("position").textContent =
    (grid.volume ? "IL " + y + "   /   XL " + x + "   ·   " : "") +
    "Trace " +
    (k + 1) +
    "   ·   NRMS " +
    display(stats[k][0], 0) +
    "%";
  return [row, col];
}
function selectTrace(i) {
  k = i;
  $("trace").value = k + 1;
  draw();
}
function selectLine(id) {
  const [r, c] = current();
  selectTrace(axis ? grid.lines[r][id] : grid.lines[id][c]);
}
function traceAt(e) {
  return indices[
    clamp(
      Math.floor(
        ((e.offsetX - 43) * indices.length) /
          (e.currentTarget.clientWidth - 52),
      ),
      0,
      indices.length - 1,
    )
  ];
}
function synthetic() {
  const nx = 80,
    ny = 48,
    nt = 360;
  const a = Array.from({ length: nt }, () => new Float32Array(nx * ny)),
    b = a.map(() => new Float32Array(nx * ny));
  let seed = 31;
  const noise = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5;
  keys = [];
  for (let i = 0; i < nx * ny; i++) {
    const x = (i % nx) / nx,
      y = Math.floor(i / nx) / ny;
    keys.push(1200 + Math.floor(i / nx) + "/" + (2500 + (i % nx)));
    const fault = x > 0.56 + 0.11 * Math.sin(5 * y) ? 9 : 0;
    const plume = Math.exp(
      -((x - 0.42) ** 2 / 0.032 + (y - 0.55) ** 2 / 0.053),
    );
    const lag = 1 + 0.24 * Math.sin(9 * x + 2 * y) + 0.12 * Math.cos(12 * y);
    for (let j = 0; j < nt; j++) {
      a[j][i] = noise() * 0.046;
      b[j][i] = noise() * 0.055;
    }
    for (let z = -3; z < 36; z++) {
      const center =
        11 * z +
        3 * Math.sin(8 * z) +
        12 * Math.sin(6 * x + 2 * y + 0.08 * z) +
        5 * Math.cos(10 * y + 3 * x) +
        fault;
      const amp = 0.52 * Math.sin(43 * z + 0.3) + 0.36 * Math.cos(z * 2.8);
      const target = Math.exp(-(((z - 18) / 3) ** 2)) * plume;
      for (
        let j = Math.max(0, Math.floor(center) - 14);
        j <= Math.min(nt - 1, center + 17);
        j++
      ) {
        const u = ((j - center) / 3.7) ** 2,
          v = ((j - center - lag - target * 1.8) / 3.7) ** 2;
        a[j][i] += amp * (1 - 2 * u) * Math.exp(-u);
        b[j][i] += amp * (1 - 0.55 * target) * (1 - 2 * v) * Math.exp(-v);
      }
    }
  }
  sourceInfo = "Synthetic · regular IL/XL grid · nominal monitor delay 2 ms";
  loadPair(a, b, 2, 1200, "North Sea model", true);
}
const ramps = [
  ["#102448", "#165e89", "#21b6ae", "#f2dc75", "#ee624b"],
  ["#2655ae", "#82b9ed", "#f4f5f6", "#f38473", "#b52239"],
];
function color(t, q = 0) {
  const u = clamp(t, 0, 1) * 4,
    p = Math.min(3, Math.floor(u));
  return [1, 3, 5].map((i) => {
    const hex = (j) => parseInt(ramps[q][j].slice(i, i + 2), 16);
    return hex(p) + (u - p) * (hex(p + 1) - hex(p));
  });
}
function raster(canvas, rows, cols, pixel, x, y, xnames, ynames) {
  const [c, w, H] = context(canvas),
    W = w - 78,
    hgt = H - 52;
  const tmp = document.createElement("canvas");
  tmp.width = cols;
  tmp.height = rows;
  const ctx = tmp.getContext("2d"),
    img = ctx.createImageData(cols, rows);
  for (let r = 0; r < rows; r++)
    for (let j = 0; j < cols; j++) {
      const rgb = pixel(r, j);
      if (rgb) {
        const pos = 4 * (r * cols + j);
        img.data.set(rgb, pos);
        img.data[pos + 3] = 255;
      }
    }
  ctx.putImageData(img, 0, 0);
  c.imageSmoothingEnabled = false;
  c.drawImage(tmp, 55, 12, W, hgt);
  const xx = 55 + ((x + 0.5) * W) / cols,
    yy = 12 + ((y + 0.5) * hgt) / rows;
  for (const [stroke, width] of [
    ["#051929bb", 3],
    ["#ffffff", 1],
  ]) {
    line(
      c,
      [
        [xx, 12],
        [xx, hgt + 12],
      ],
      stroke,
      width,
    );
    if (rows > 1)
      line(
        c,
        [
          [55, yy],
          [55 + W, yy],
        ],
        stroke,
        width,
      );
  }
  for (const horizontal of [true, false]) {
    const labels = horizontal ? xnames : ynames;
    const count = Math.min(
      labels.length - 1,
      Math.max(1, Math.floor((horizontal ? W : hgt) / 72)),
    );
    c.textAlign = horizontal ? "center" : "right";
    for (let t = 0; t <= count; t++) {
      const idx = Math.round((t * (labels.length - 1)) / (count || 1));
      c.fillText(
        labels[idx],
        horizontal ? 55 + ((idx + 0.5) * W) / cols : 49,
        horizontal ? H - 18 : 16 + ((idx + 0.5) * hgt) / rows,
        48,
      );
    }
  }
  canvas.onclick = (e) => {
    const a = clamp(Math.floor(((e.offsetX - 55) * cols) / W), 0, cols - 1),
      b = clamp(Math.floor(((e.offsetY - 12) * rows) / hgt), 0, rows - 1);
    if (["map", "preMap", "postMap"].includes(canvas.id))
      selectTrace(grid.lines[b][a]);
    else {
      $("slice").value = b;
      selectTrace(
        canvas.id === "inline"
          ? grid.lines[grid.il.indexOf(grid.pairs[k][0])][a]
          : grid.lines[a][grid.xl.indexOf(grid.pairs[k][1])],
      );
    }
  };
}
function maps(r, c) {
  const { il, xl, lines, volume } = grid;
  const q = $("attribute").selectedIndex,
    t = +$("slice").value;
  const range = [
    [0, 200],
    [0, 100],
    [-1, 1],
    [0, 2],
    [-peak, peak],
    [-peak, peak],
    [-peak, peak],
  ][q];
  const sample = (j, i, type) =>
    type === 0 ? A[j][i] : type === 1 ? B[j - s]?.[i] : B[j - s]?.[i] - A[j][i];
  const val = (i) => (q < 4 ? stats[i][q] : sample(t, i, q - 4));
  if (!$("stretch").selectedIndex) {
    const vals = stats.map((_, i) => val(i)).filter(Number.isFinite);
    if (vals.length) {
      let min = Math.min(...vals),
        max = Math.max(...vals);
      if (q >= 4) {
        max = Math.max(Math.abs(min), Math.abs(max));
        min = -max;
      }
      if (max - min > 1e-10) {
        range[0] = min;
        range[1] = max;
      }
    }
  }
  const grad = q >= 4 || q === 2 ? 1 : 0;
  $("legend").style.background =
    "linear-gradient(90deg," + ramps[grad].join(",") + ")";
  $("low").textContent = fmt(range[0]);
  $("high").textContent = fmt(range[1]);
  $("timeRead").textContent = fmt(time(t)) + " ms";
  $("point").textContent =
    (volume ? "IL " + il[r] + "  /  XL " + xl[c] : "Trace " + (k + 1)) +
    "   ·   " +
    display(val(k), q);
  $("mapLabel").textContent = volume
    ? "Inline ↓   ·   Crossline →"
    : "Trace order →";
  raster(
    $("map"),
    il.length,
    xl.length,
    (y, x) => {
      const v = val(lines[y][x]);
      return isFinite(v)
        ? color((v - range[0]) / (range[1] - range[0]), grad)
        : null;
    },
    c,
    r,
    xl,
    volume ? il : [""],
  );
  $("crossPanel").hidden = !volume;
  const times = Array.from({ length: m }, (_, j) => fmt(time(j)));
  function section(id, list, labels, index) {
    raster(
      $(id),
      m,
      list.length,
      (j, z) => {
        const v = sample(j, list[z], $("survey").selectedIndex);
        return isFinite(v) ? color(0.5 + (0.5 * v) / peak, 1) : null;
      },
      index,
      t,
      labels,
      times,
    );
  }
  $("ilTitle").textContent = volume ? "Inline " + il[r] : "Section";
  section("inline", lines[r], xl, c);
  if (volume) {
    $("xlTitle").textContent = "Crossline " + xl[c];
    section(
      "crossline",
      lines.map((row) => row[c]),
      il,
      r,
    );
  }
}
// One-sided Hann amplitude spectrum, normalized by coherent window gain.
function spectrum(values) {
  const N = 2 ** Math.ceil(Math.log2(values.length)),
    x = new Float64Array(N),
    y = new Float64Array(N);
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  let gain = 0;
  values.forEach((v, i) => {
    const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (values.length - 1));
    x[i] = (v - mean) * w;
    gain += w;
  });
  for (let i = 1, j = 0; i < N; i++) {
    let bit = N >> 1;
    while (j & bit) {
      j ^= bit;
      bit >>= 1;
    }
    j ^= bit;
    if (i < j) [x[i], x[j]] = [x[j], x[i]];
  }
  for (let len = 2; len <= N; len *= 2)
    for (let j = 0; j < N; j += len)
      for (let p = 0; p < len / 2; p++) {
        const a = j + p,
          b = a + len / 2,
          w = (-2 * Math.PI * p) / len;
        const re = x[b] * Math.cos(w) - y[b] * Math.sin(w),
          im = x[b] * Math.sin(w) + y[b] * Math.cos(w);
        x[b] = x[a] - re;
        y[b] = y[a] - im;
        x[a] += re;
        y[a] += im;
      }
  return Array.from(
    { length: N / 2 + 1 },
    (_, i) => (Math.hypot(x[i], y[i]) * (i && i < N / 2 ? 2 : 1)) / gain,
  );
}
let spectra, df;
function frequency() {
  const [c, w, H] = context($("fft")),
    L = h - l + 1;
  $("freqInfo").textContent = "Trace " + (k + 1) + " · " + L + " samples";
  $("freqTrace").max = n;
  $("freqTrace").value = k + 1;
  $("freqSave").disabled = L < 8;
  if (L < 8) {
    $("peaks").textContent = "Select at least eight samples.";
    return;
  }
  const a = A.slice(l, h + 1).map((row) => row[k]),
    b = B.slice(l - s, h - s + 1).map((row) => row[k]);
  spectra = [a, b, a.map((v, j) => b[j] - v)].map(spectrum);
  const ny = 500 / dt;
  df = ny / (spectra[0].length - 1);
  const max = Math.max(...spectra.flat()) || 1;
  const W = w - 100,
    height = H - 72;
  const log = $("db").checked;
  c.textAlign = "center";
  for (let i = 0; i <= 5; i++) {
    const x = 65 + (i * W) / 5,
      y = 22 + (i * height) / 5;
    line(
      c,
      [
        [x, 22],
        [x, height + 22],
      ],
      "#314055",
    );
    line(
      c,
      [
        [65, y],
        [W + 65, y],
      ],
      "#314055",
    );
    c.fillText(fmt((i * ny) / 5), x, H - 30, W / 5);
    c.fillText(
      log ? -16 * i : (max * (1 - i / 5)).toPrecision(3),
      31,
      y + 3,
      54,
    );
  }
  c.fillText("Frequency (Hz)", w / 2, H - 8);
  $("peaks").replaceChildren();
  spectra.forEach((v, q) => {
    const peak = Math.max(...v.slice(1));
    const label = document.createElement("span");
    label.style.color = colors[q];
    label.textContent =
      ["Baseline", "Monitor", "Difference"][q] +
      "  " +
      (peak ? (v.indexOf(peak, 1) * df).toFixed(2) + " Hz" : "—");
    $("peaks").append(label);
    line(
      c,
      v.map((amp, j) => [
        65 + (W * j) / (v.length - 1),
        22 +
          height *
            (log
              ? clamp((-20 * Math.log10(amp / max)) / 80, 0, 1)
              : 1 - amp / max),
      ]),
      colors[q],
      1.6,
    );
  });
}
function initialize() {
  $("direction").onchange = () => {
    axis = $("direction").selectedIndex;
    draw();
  };
  $("lineNo").oninput = () => selectLine(+$("lineNo").value);
  for (const id of ["slice", "attribute", "survey", "db", "stretch"])
    $(id).oninput = draw;
  $("freqTrace").onchange = () =>
    selectTrace(clamp(Math.round(+$("freqTrace").value) - 1, 0, n - 1));
  $("freqSave").onclick = () =>
    download(
      "spectrum.csv",
      [
        "Trace,Start ms,End ms,Shift ms,Hz,Baseline,Monitor,Difference",
        ...spectra[0].map((_, i) =>
          [
            k + 1,
            time(l),
            time(h),
            dt * s,
            i * df,
            ...spectra.map((a) => a[i]),
          ].join(","),
        ),
      ].join("\n"),
      "text/csv",
    );
}
let database;
const fields = [
  "start",
  "end",
  "shift",
  "trace",
  "slice",
  "survey",
  "direction",
  "attribute",
  "stretch",
  "gain",
  "palette",
  "notes",
  "limit",
];
async function localData(method, arg) {
  if (!database)
    database = await new Promise((resolve, reject) => {
      const req = indexedDB.open("strata-4d-projects", 1);
      req.onupgradeneeded = () =>
        req.result.createObjectStore("projects", { autoIncrement: true });
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  return new Promise((resolve, reject) => {
    const tx = database.transaction(
      "projects",
      ["get", "getAllKeys"].includes(method) ? "readonly" : "readwrite",
    );
    const req = tx.objectStore("projects")[method](arg);
    tx.oncomplete = () => resolve(req.result);
    tx.onabort = () => reject(tx.error);
  });
}
function localError(e) {
  $("message").textContent = "Local storage error. " + e.message;
}
async function projects() {
  $("library").showModal();
  $("message").textContent = "";
  $("project").value = projectName.slice(0, 100);
  try {
    await listLocal();
  } catch (e) {
    localError(e);
  }
}
async function listLocal() {
  const list = $("saved");
  list.replaceChildren();
  for (const id of (await localData("getAllKeys")).reverse()) {
    const { title, created } = (await localData("get", id)) || {};
    if (!title) continue;
    const row = document.createElement("div"),
      label = document.createElement("p"),
      open = document.createElement("button"),
      remove = document.createElement("button");
    label.textContent = title + " · " + new Date(created).toLocaleString();
    open.textContent = "Open";
    remove.textContent = "Delete";
    open.onclick = async () => {
      try {
        const p = await localData("get", id);
        if (!p) throw Error("Project unavailable.");
        if (
          !confirm(
            "Replace the current session with the saved project? Unsaved changes will be lost.",
          )
        )
          return;
        keys = p.keys;
        sourceInfo = p.sourceInfo;
        loadPair(p.A, p.B, p.dt, p.t0, p.name);
        $("source").textContent = p.source;
        for (const field of fields) $(field).value = p.values[field];
        threshold = +$("limit").value;
        axis = $("direction").selectedIndex;
        $("printed").textContent = $("notes").value;
        zoomed = p.zoomed;
        if (p.windows) restoreWindows(p.windows);
        update();
        show(p.view);
        $("library").close();
      } catch (e) {
        localError(e);
      }
    };
    remove.onclick = async () => {
      if (!confirm("Delete this local copy of " + title + "?")) return;
      try {
        await localData("delete", id);
        row.remove();
        $("message").textContent = "Copy deleted.";
      } catch (e) {
        localError(e);
      }
    };
    row.append(label, open, remove);
    list.append(row);
  }
}
async function saveLocal() {
  const title = $("project").value.trim();
  if (!title) {
    $("message").textContent = "Enter a name.";
    return;
  }
  $("storeProject").disabled = true;
  try {
    await localData("add", {
      title,
      A,
      B,
      keys,
      dt,
      t0,
      sourceInfo,
      name: projectName,
      source: $("source").textContent,
      view,
      windows: windowSettings(),
      zoomed,
      created: Date.now(),
      values: Object.fromEntries(fields.map((id) => [id, $(id).value])),
    });
    $("message").textContent = "Saved on this device.";
    await listLocal();
  } catch (e) {
    localError(e);
  } finally {
    $("storeProject").disabled = false;
  }
}
