const assert = require("node:assert/strict");
const { csv, segy, pair } = require("./reader");
function fixture(code) {
  const width = code === 8 ? 1 : code === 3 ? 2 : 4;
  const stride = 240 + width * 2,
    buf = new ArrayBuffer(3600 + stride * 2),
    v = new DataView(buf);
  for (const [p, x] of [
    [3216, 2000],
    [3220, 2],
    [3224, code],
    [3500, 256],
  ])
    v.setUint16(p, x);
  for (let i = 0; i < 2; i++) {
    const p = 3600 + i * stride;
    v.setInt32(p + 192, i + 1);
    if (code === 1) v.setUint32(p + 240, 0xc1100000);
    else
      v[{ 2: "setInt32", 3: "setInt16", 5: "setFloat32", 8: "setInt8" }[code]](
        p + 240,
        -1,
      );
  }
  return buf;
}
for (const c of [1, 2, 3, 5, 8]) assert.equal(segy(fixture(c)).data[0][0], -1);
const a = segy(fixture(5)),
  b = segy(fixture(1));
assert.match(pair(a, b), /matched/);
b.keys.reverse();
assert.throws(() => pair(a, b), /headers differ/);
assert.throws(() => segy(fixture(5).slice(0, -1)));
assert.throws(() => csv("1,2\n3,NaN", 2, 0));
assert.throws(() => csv("1,2\n3,4", 0, 0));
assert.throws(() => pair(a, csv("1,2\n3,4", 1, 0)));
console.log("Reader checks passed");

const {synth}=require("./reader");
const model=()=>csv("2000,2000,2000\n".repeat(40)+"3000,3000,3000\n".repeat(40),2,0);
for (const dx of [0,10]){
  const set=[model(),model()];
  synth(set,{dz:5,hz:30,dx});
  assert.deepEqual(set[0].data,set[1].data);
  assert(Math.abs(set[0].data[100][1]-.2)<1e-8);
}
const model2=model();
for (const row of model2.data) row[1]=2000;
synth([model2,model()],{dz:5,hz:30,dx:10});
assert(model2.data[100][1]>0 && model2.data[100][1]<.2);
assert.throws(()=>synth([model(),model()],{dz:5,hz:200,dx:0}));
console.log("Synthetic tests passed");
// A valid integer header interval must survive ms conversion (1001 µs).
const odd=fixture(5),head=new DataView(odd);
for(const p of [3216,3716,3964])head.setUint16(p,1001);
assert.equal(segy(odd).d,1.001);
head.setUint16(3964,1002);
assert.throws(()=>segy(odd),/sampling/);
head.setUint16(3500,2);
assert.throws(()=>segy(odd),/rev/);
const legacy=fixture(5),legacyView=new DataView(legacy);
legacyView.setUint16(3500,0);legacyView.setInt32(3780,12345);
const legacyInput=segy(legacy);
assert.equal(legacyInput.coordinates[0],null);
assert(legacyInput.headers[0].slice(180,188).every(v=>v===0));
