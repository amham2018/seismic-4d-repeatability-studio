const assert=require("node:assert/strict");
const {trackSurface,pickCorrelation,snapEvent}=require("./tracking");
const {synthPair,preset,makeCatalog}=require("./modeling");
const lines=Array.from({length:8},(_,y)=>Array.from({length:10},(_,x)=>10*y+x));
const a=Array.from({length:92},()=>new Float32Array(80));
const top=i=>20+i%10+Math.floor(i/10)+(i%10>5?12:0);
for(let i=0;i<80;i++)for(let j=0;j<a.length;j++){
  const z=j-top(i);
  a[j][i]=.5*Math.exp(-z*z/6)-Math.exp(-((z-18)**2)/8)+.005*Math.sin(6*j+i);
}
const opts={mode:"xc",sign:1,step:3,radius:5,cut:.9,threshold:.3,gap:0,low:0,high:91};
const run=(changes={},seeds=[[0,20]],guide=null)=>trackSurface({a,lines,seeds,guide,opts:{...opts,...changes}});
assert.equal(snapEvent(a,0,18,1,4),20);
assert(pickCorrelation(a,0,20,1,21,5)>.99);
assert.equal(run().length,48);
const guide=lines.flat().map(top);
const guided=run({},[[0,20]],guide);
assert.equal(guided.length,80);
assert(guided.every(p=>p.j===top(p.i)));
assert.equal(run({sign:-1},[[0,38],[9,top(9)+18]]).length,80);
const bed=run({mode:"bed"},[]);
assert.equal(bed.length,80);
assert(bed.every(p=>p.j===top(p.i)));
const fill=run({mode:"fill",gap:5},[[0,20],[5,25],[70,27]],guide);
assert.equal(fill.find(p=>p.i===2).j,22);
assert(!fill.find(p=>p.i===10));
assert.equal(run({mode:"fill",gap:5},[[0,20],[5,65]]).length,2);
for(const row of a)row[3]=0;
assert(!run().some(p=>p.i===3));
assert.equal(run({gap:1}).find(p=>p.i===3).kind,"filled");
assert.throws(()=>run({},[]));
const grid=Array.from({length:56},(_,y)=>Array.from({length:96},(_,x)=>96*y+x));
for(const id of ["gas-braid","gas-wells","gas-ring"]){
  const p=makeCatalog(preset).find(item=>item.id===id).params;
  const {a,first,surfaces}=synthPair({...p,noise:180});
  const truth=surfaces.h1.times.map(t=>(t-first)/2);
  const seeds=[12,48,85].map(x=>28*96+x).map(i=>[i,snapEvent(a,i,Math.round(truth[i]),-1,3)]);
  const picks=trackSurface({a,lines:grid,seeds,opts:{...opts,low:120,high:195,step:4,radius:7,cut:.8,sign:-1}});
  const valid=picks.filter(q=>Math.abs(q.j-truth[q.i])<=1).length;
  console.log(id,picks.length,valid,"within one sample of modeled sand top");
  assert(valid>grid.flat().length*.85&&valid/picks.length>.98);
}
const triangle=run({mode:"fill",gap:8,triangles:true},[[0,20],[6,26],[72,29]]);
assert.equal(triangle.find(p=>p.i===23).j,25);
assert(!triangle.find(p=>p.i===79));
