const assert=require("node:assert/strict");
const {lagAnalysis,gateSamples,supportCheck,quantile,scanSurvey}=require("./science");
const {evaluateWindow}=require("./windowing");
const sig=t=>Math.exp(-((t-50)**2)/50)*Math.cos(.42*t)+.2*Math.exp(-((t-70)**2)/27);
const series=d=>Array.from({length:112},(_,i)=>sig(i-d));
const x=series(0);
for(const lag of [-3.4,-1,0,.37,2,3.1]){
  const fit=lagAnalysis(x,series(lag).map(y=>2*y+3),6,2);
  assert.equal(fit.flag,"ok");assert(Math.abs(fit.delay-2*lag)<.05);
}
assert.equal(lagAnalysis(x,series(6),6,2).flag,"search limit");
assert.equal(lagAnalysis(x,x.map(()=>1),6,2).flag,"no variance");
assert.equal(lagAnalysis(x,x,55,2).flag,"short gate");
const periodic=x.map((_,i)=>Math.cos(i*Math.PI/2));
assert.equal(lagAnalysis(periodic,periodic,6,2).flag,"ambiguous");
assert.equal(supportCheck([[0,10]],[[14,20]],2).overlap,1);
assert.equal(supportCheck([[0,10]],[[15,20]],2).overlap,0);
assert.equal(quantile([1,2,3,4],.5),2.5);
const a=x.map(v=>[v]), b=series(2).map(v=>[v]),g=[10,99],taps=[1,0,0,0,0];
const samples=gateSamples(a,b,0,g,0,taps);
assert.deepEqual(samples.x,samples.y);
const calc=(aa,bb,ab,dd)=>[200*Math.sqrt(dd)/(Math.sqrt(aa)+Math.sqrt(bb)),0,ab/Math.sqrt(aa*bb),Math.sqrt(bb/aa)];
const result={ranges:[g],operator:{coefficients:taps},...evaluateWindow(a,b,[g],0,taps,calc)};
const post=scanSurvey(a,b,result,0,2,4,true)[0];
assert.equal(post.residual,0);assert.equal(post.nrms,0);assert(Math.abs(post.delay)<.01);
assert(Math.abs(scanSurvey(a,b,result,0,2,4,false)[0].delay-4)<.01);
console.log("Delay, ambiguity, overlap, FIR and change metrics passed");

// Exercise the actual interval selector logic with two identical events,
// both delayed by 1 sample, then a second event delayed by 3 samples.
const vm=require("node:vm"),fs=require("node:fs");
const script=fs.readFileSync("lab.js","utf8");
function combo(value=""){
  return {options:[],value,selectedIndex:-1,replaceChildren(...opts){
    this.options=opts;this.value=opts[0]?.value??"";this.selectedIndex=opts.length?0:-1;
  }};
}
const controls={labWindow:combo(),refWindow:combo(),stage:{options:[{},{}]},attribute:{value:"relative",options:[{}]},refLabel:{},
  minPeak:combo("0.7"),lagRadius:combo("5"),clipMap:combo("robust")};
const fake={controls,scanSurvey,quantile,grid:{},fmt:x=>x,dt:2,s:0,
  $:id=>controls[id],Option:class {constructor(t,i){this.value=String(i)}},
  A:a.concat(a),B:series(1).concat(series(3)).map(v=>[v]),
  winResult:{results:[0,112].map(j=>({...result,operator:null,ranges:[[j+10,j+99]]})),
    config:{windows:[{start:20,end:198},{start:244,end:422}]}}};
vm.runInNewContext(script+';labState=syncLab();controls.labWindow.value="1";status=syncLab()',fake);
assert(Math.abs(fake.status.values[0]-4)<.01);
controls.labWindow.value="0";
vm.runInNewContext('status=syncLab()',fake);
assert(Math.abs(fake.status.values[0]+4)<.01);
console.log("Reference subtraction and interval swap passed");

const {bulkAlignment}=require("./science");
{
 const a=series(0).map(x=>[x]), b=series(3).map(x=>[-2*x]);
 const c=b.map(([x])=>[-x]);
 assert.equal(bulkAlignment(a,c,0,111,8).shift,-3);
 assert.equal(bulkAlignment(a,c,0,111,3).reason,"Peak at search limit");
 assert.equal(bulkAlignment(a,c,0,2,4).reason,"Gate too short");
 const zero=a.map(()=>[0]);
 assert.equal(bulkAlignment(a,zero,0,111,3).reason,"No common energy");
 assert.equal(bulkAlignment(a.map(()=>[1]),a.map(()=>[2]),0,111,3).reason,"Tied peaks");
 const result={ranges:[[0,111]],rows:[[[0,0,1,2]]]};
 const map=monitor=>scanSurvey(a,monitor,result,0,2,4,false)[0];
 const x2=map(a.map(([v])=>[-2*v]));
 assert.equal(x2.gain,-.5);
 assert(Math.abs(x2.db-6.02059991328)<1e-8);
 assert.equal(map(zero).db,null);
 assert.equal(map(zero).gain,null);
}
