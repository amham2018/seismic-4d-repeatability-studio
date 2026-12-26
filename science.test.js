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
