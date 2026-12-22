// Inclusive sample windows. Require complete coverage, including filter support.
function bounds(win, picks, n, m, t0, dt, shift, radius) {
  return Array.from({ length: n }, (_, i) => {
    const ref = win.relative ? picks[i] : 0;
    if (!Number.isFinite(ref)) return null;
    const start = Math.ceil((ref + win.start - t0) / dt - 1e-7);
    const end = Math.floor((ref + win.end - t0) / dt + 1e-7);
    return start >= 0 &&
      end < m &&
      start - shift >= radius &&
      end - shift < m - radius &&
      end > start
      ? [start, end]
      : null;
  });
}
function horizon(text, n, keys) {
  const rows = text
    .trim()
    .split(/\r?\n/)
    .map((row) => row.split(",").map((x) => x.trim()));
  if (/^(trace|il|inline)$/i.test(rows[0][0])) rows.shift();
  const ids = new Map(keys.map((key, i) => [key, i]));
  const picks = Array(n).fill(null);
  const width = rows[0]?.length;
  if (width !== 2 && width !== 3)
    throw Error("Expected trace,time_ms or inline,crossline,time_ms.");
  if (width === 3 && (ids.size !== n || keys.includes("")))
    throw Error("Use trace numbers for this dataset.");
  for (const fields of rows) {
    const nums = fields.map(Number);
    const i = width === 2 ? nums[0] - 1 : ids.get(nums[0] + "/" + nums[1]);
    if (
      fields.length !== width ||
      fields.includes("") ||
      !nums.every(Number.isFinite) ||
      !Number.isInteger(i) ||
      i < 0 ||
      i >= n ||
      picks[i] !== null
    )
      throw Error("Invalid, duplicate or unknown pick at " + fields.join(", "));
    picks[i] = nums.at(-1);
  }
  return picks;
}
// Regularized normal equations, solved by Cholesky. Positive lag delays monitor.
function estimate(a, b, ranges, shift, radius, percent, symmetric = false) {
  const size = radius * 2 + 1,
    G = Array.from({ length: size }, () => new Float64Array(size)),
    rhs = new Float64Array(size),
    v = new Float64Array(size);
  let count = 0,
    energy = 0;
  ranges.forEach((range, i) => {
    if (!range) return;
    for (let j = range[0]; j <= range[1]; j++) {
      count++;
      energy += a[j][i] ** 2;
      for (let p = 0; p < size; p++) {
        const x = (v[p] = b[j - shift + radius - p][i]);
        rhs[p] += x * a[j][i];
        for (let q = 0; q <= p; q++) G[p][q] += x * v[q];
      }
    }
  });
  // Averaging the objective with its lag reversal constrains the solution to even symmetry.
  if (symmetric) {
    const copy = G.map((row) => row.slice()),
      original = rhs.slice();
    for (let i = 0; i < size; i++) {
      rhs[i] = (original[i] + original[size - 1 - i]) / 2;
      for (let j = 0; j <= i; j++)
        G[i][j] = (copy[i][j] + copy[size - 1 - j][size - 1 - i]) / 2;
    }
  }
  const ridge =
    ((percent / 100) * G.reduce((sum, row, p) => sum + row[p], 0)) / size;
  if (count < size || !energy || !(ridge > 0))
    throw Error(
      "Insufficient training samples or energy. Check the seabed, window and operator length.",
    );
  for (let i = 0; i < size; i++) {
    G[i][i] += ridge;
    for (let j = 0; j <= i; j++) {
      let x = G[i][j];
      for (let p = 0; p < j; p++) x -= G[i][p] * G[j][p];
      G[i][j] = i === j ? Math.sqrt(x) : x / G[j][j];
    }
    for (let j = 0; j < i; j++) rhs[i] -= G[i][j] * rhs[j];
    rhs[i] /= G[i][i];
  }
  for (let i = size - 1; i >= 0; i--) {
    for (let j = i + 1; j < size; j++) rhs[i] -= G[j][i] * rhs[j];
    rhs[i] /= G[i][i];
  }
  if (!rhs.every(Number.isFinite))
    throw Error("Unstable fit. Increase damping.");
  return { coefficients: Array.from(rhs), count };
}
function evaluateWindow(a, b, ranges, shift, coefficients, metric) {
  const sum = [0, 0, 0, 0],
    post = [0, 0, 0, 0];
  const rows = ranges.map((range, i) => {
    if (!range) return null;
    let aa = 0,
      bb = 0,
      ab = 0,
      dd = 0,
      ff = 0,
      af = 0,
      rr = 0;
    for (let j = range[0]; j <= range[1]; j++) {
      const x = a[j][i],
        y = b[j - shift][i];
      let f = y;
      if (coefficients) {
        f = 0;
        for (let p = 0; p < coefficients.length; p++)
          f +=
            coefficients[p] *
            b[j - shift + (coefficients.length - 1) / 2 - p][i];
      }
      aa += x * x;
      bb += y * y;
      ab += x * y;
      dd += (x - y) ** 2;
      ff += f * f;
      af += x * f;
      rr += (x - f) ** 2;
    }
    const u = [aa, bb, ab, dd],
      v = [aa, ff, af, rr];
    for (let p = 0; p < 4; p++) {
      sum[p] += u[p];
      post[p] += v[p];
    }
    return [metric(...u), metric(...v)];
  });
  return { rows, pooled: [metric(...sum), metric(...post)] };
}
if (typeof module !== "undefined")
  module.exports = { bounds, horizon, estimate, evaluateWindow };

// DTFT of the centered FIR, evaluated in physical Hz, excluding bulk shift.
function operatorSpectrum(taps, interval, steps = 512) {
  const values = Array.from({ length: steps + 1 }, (_, j) => {
    let re = 0,
      im = 0;
    taps.forEach((a, p) => {
      const angle = ((Math.PI * j) / steps) * (p - (taps.length - 1) / 2);
      re += a * Math.cos(angle);
      im -= a * Math.sin(angle);
    });
    return [
      (j * 500) / (interval * steps),
      Math.hypot(re, im),
      (Math.atan2(Math.abs(im) < Math.abs(re) * 1e-12 ? 0 : im, re) * 180) /
        Math.PI,
    ];
  });
  const floor = Math.max(...values.map((v) => v[1])) * 1e-10;
  for (const v of values) if (v[1] <= floor) v[2] = null;
  return values;
}
if (typeof module !== "undefined")
  module.exports.operatorSpectrum = operatorSpectrum;
