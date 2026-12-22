// Each parsed section is sample-major, matching the display and QC loops.
function check(ok, message) {
  if (!ok) throw Error(message);
}
function size(n, m) {
  check(
    n >= 2 && m >= 2 && n <= 16000 && m <= 16000 && n * m <= 2000000,
    "Use 2–16,000 traces and samples, up to 2 million values per survey.",
  );
}
function csv(text, d, t) {
  check(
    d >= 0.00001 && d <= 10000 && Math.abs(t) < 1e8,
    "Check the first sample and interval (0.00001–10000 ms).",
  );
  const rows = text.trim().split(/\r?\n/),
    n = rows[0].split(",").length;
  size(n, rows.length);
  const data = rows.map((row, i) => {
    const fields = row.split(",");
    check(
      fields.length === n &&
        fields.every(
          (v) =>
            /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(v.trim()) &&
            Math.abs(+v) <= 1e75,
        ),
      "Invalid CSV data on row " + (i + 1),
    );
    return Float64Array.from(fields, Number);
  });
  return { data, d, t, format: "CSV", keys: [] };
}
function segy(buf) {
  const v = new DataView(buf),
    u = (p) => v.getUint16(p),
    i = (p) => v.getInt16(p);
  check(v.byteLength >= 3600, "Incomplete SEG-Y file header.");
  const code = u(3224),
    bytes = { 1: 4, 2: 4, 3: 2, 5: 4, 8: 1 }[code],
    rev = u(3500),
    ext = rev ? i(3504) : 0;
  check(
    bytes && rev <= 256 && ext >= 0,
    "Expected big-endian SEG-Y rev 0/1, format 1, 2, 3, 5 or 8 with known header count.",
  );
  const first = 3600 + ext * 3200,
    m = u(3220),
    d = u(3216) / 1000,
    stride = 240 + bytes * m,
    n = (buf.byteLength - first) / stride;
  check(
    d && Number.isInteger(n),
    "Check interval, fixed trace length and file completeness.",
  );
  size(n, m);
  const t = i(first + 108),
    data = Array.from({ length: m }, () => new Float64Array(n)),
    keys = [];
  function value(p) {
    if (code === 5) return v.getFloat32(p);
    if (code === 2) return v.getInt32(p);
    if (code === 3) return i(p);
    if (code === 8) return v.getInt8(p);
    const x = v.getUint32(p);
    return (
      (((x >>> 31 ? -1 : 1) * (x & 0xffffff)) / 16777216) *
      16 ** (((x >>> 24) & 127) - 64)
    );
  }
  for (let a = 0; a < n; a++) {
    const p = first + a * stride;
    check(
      (u(p + 114) || m) === m &&
        (u(p + 116) || d * 1000) === d * 1000 &&
        i(p + 108) === t,
      "Inconsistent sampling or delay at trace " + (a + 1),
    );
    const il = v.getInt32(p + 188),
      xl = v.getInt32(p + 192);
    keys.push(rev && (il || xl) ? il + "/" + xl : "");
    for (let j = 0; j < m; j++) {
      const x = value(p + 240 + j * bytes);
      check(Number.isFinite(x), "Nonfinite amplitude at trace " + (a + 1));
      data[j][a] = x;
    }
  }
  return {
    data,
    d,
    t,
    keys,
    format: "SEG-Y " + (rev ? 1 : 0) + " · format " + code,
  };
}
function pair(a, b) {
  check(
    a.data.length === b.data.length &&
      a.data[0].length === b.data[0].length &&
      a.d === b.d &&
      a.t === b.t,
    "Dimensions, interval and first sample must match.",
  );
  check(
    a.keys.every((x, i) => x === b.keys[i]),
    "Inline/crossline headers differ. Reorder and co-register the surveys before importing.",
  );
  return a.keys.length &&
    a.keys.every(Boolean) &&
    new Set(a.keys).size === a.keys.length
    ? "IL/XL headers matched"
    : "Paired by position · verify trace order";
}
if (typeof self !== "undefined")
  self.onmessage = async ({ data: { files, d, t } }) => {
    try {
      const sections = [];
      for (const file of files) {
        check(file.size <= 48000000, "Maximum file size is 48 MB.");
        try {
          sections.push(
            /\.csv$/i.test(file.name)
              ? csv(await file.text(), d, t)
              : segy(await file.arrayBuffer()),
          );
        } catch (e) {
          throw Error(file.name + " — " + e.message);
        }
      }
      const [a, b] = sections,
        mode = pair(a, b);
      self.postMessage(
        { a, b, mode },
        sections.flatMap((x) => x.data.map((row) => row.buffer)),
      );
    } catch (e) {
      self.postMessage({ error: e.message });
    }
  };
if (typeof module !== "undefined") module.exports = { csv, segy, pair };
