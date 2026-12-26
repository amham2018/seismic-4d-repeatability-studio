const assert = require("node:assert/strict");
const { bounds, horizon, estimate, evaluateWindow } = require("./windowing");
const picks = horizon("inline,crossline,time_ms\n5,23,1010\n5,22,1006", 3, [
  "5/22",
  "5/23",
  "5/24",
]);
assert.deepEqual(picks, [1006, 1010, null]);
assert.deepEqual(
  bounds({ relative: true, start: 1, end: 6 }, picks, 3, 30, 1000, 2, 0, 1),
  [[4, 6], [6, 8], null],
);
assert.deepEqual(
  bounds(
    { relative: false, start: 1000, end: 1010 },
    picks,
    3,
    30,
    1000,
    2,
    1,
    1,
  ),
  [null, null, null],
);
assert.throws(() => horizon("1,1000\n1,1002", 3, []));
const B = Array.from({ length: 100 }, (_, j) => [
  Math.sin(j * j),
  Math.cos(1.3 * j * j),
]);
const A = B.map((row, j) =>
  row.map((v, i) =>
    j === 0 || j === 99 ? 0 : 0.3 * B[j + 1][i] + 0.8 * v - 0.2 * B[j - 1][i],
  ),
);
const fit = estimate(
  A,
  B,
  [
    [2, 49],
    [2, 49],
  ],
  0,
  1,
  0.001,
);
fit.coefficients.forEach((x, i) =>
  assert.ok(Math.abs(x - [0.3, 0.8, -0.2][i]) < 0.00002),
);
const result = evaluateWindow(
  A,
  B,
  [[50, 98], null],
  0,
  fit.coefficients,
  (a, b, c, d) => Math.sqrt(d / a),
);
assert.equal(result.rows[1], null);
assert.ok(result.pooled[0] > 0.1 && result.pooled[1] < 0.00002);
console.log("Window tests passed", fit);
const { operatorSpectrum } = require("./windowing");
const delay = operatorSpectrum([0, 0, 1], 2);
assert.deepEqual(delay[256], [125, 1, -90]);
const difference = operatorSpectrum([0, 1, -1], 2);
assert.equal(difference[0][2], null);
assert.equal(difference.at(-1)[1], 2);
const symmetric = estimate(
  A,
  B,
  [
    [2, 49],
    [2, 49],
  ],
  0,
  1,
  1,
  true,
);
assert.ok(
  Math.abs(symmetric.coefficients[0] - symmetric.coefficients[2]) < 1e-10,
);
const surfaces={h1:{times:[1001,1006,null,1012]},h2:{times:[1016,1028,1020,1010]}};
const follow=(surface,start,end)=>bounds({surface,start,end},[],4,20,1000,2,0,0,surfaces);
assert.deepEqual(follow("between",0,0),[[1,8],[3,14],null,null]);
assert.deepEqual(follow("between",4,-2),[[3,7],[5,13],null,null]);
assert.deepEqual(follow("h2",-4,4),[[6,10],[12,16],[8,12],[3,7]]);
assert.deepEqual(follow("h1",-4,6),[null,[1,6],null,[4,9]]);
