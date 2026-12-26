const {bounds}=require("./windowing");
const {geologyAt}=require("./geology");
const assert=require("node:assert/strict");
const {preset,modelGates,checkedModel,synthPair,makeCatalog,gasPhysics,targetWeight}=require("./modeling");
const {lagAnalysis}=require("./science");
const list=makeCatalog(preset),ids=new Set(),samples=new Set();
assert.equal(list.length,134);
for(const {id,params} of list){
  assert(!ids.has(id));ids.add(id);
  assert.deepEqual(checkedModel(JSON.parse(JSON.stringify(params))),params);
  if(params.demoId)assert.equal(checkedModel({...params,seed:params.seed+1}).demoId,undefined);
  const {a,b,keys,first,surfaces}=synthPair(params);
  const ranges=modelGates(params.kind==="gas").map(win=>bounds(win,[],keys.length,a.length,first,2,0,4,surfaces));
  for(const gates of ranges){
    assert(gates.every(Boolean),id+" coverage");
    assert(new Set(gates.map(g=>g[0])).size>1,id+" follows structure");
  }
  assert.equal(a.length,b.length);
  assert.equal(keys.length,a[0].length);
  let power=0,highest=0,index=0;
  const rms=new Float64Array(keys.length);
  for(let j=0;j<a.length;j++){
    for(let i=0;i<keys.length;i++){
      const d=(a[j][i]-b[j][i])**2;
      power+=d;
      if(j>=ranges[1][i][0]&&j<=ranges[1][i][1])rms[i]+=d;
    }
  }
  assert(Number.isFinite(power)&&power>0,id);
  assert(!samples.has(power),"Duplicate response "+id);
  samples.add(power);
  rms.forEach((v,i)=>{if(v>highest){index=i;highest=v}});
  if(params.kind==="gas"){
    const [start,end]=ranges[2][index];
    const section=rows=>rows.slice(start,end+1).map(row=>row[index]);
    const lag=lagAnalysis(section(a),section(b),12,2);
    assert.equal(lag.flag,"ok",id);
    const w=targetWeight(params,index%96/96,Math.floor(index/96)/56);
    const scale=params.geology?geologyAt(params,index%96/96,Math.floor(index/96)/56).scale:1;
    const target=gasPhysics(params,w,scale).twt-gasPhysics(params,0,scale).twt;
    assert(Math.abs(lag.delay-target)<.40,id+" "+lag.delay+" vs "+target);
  }
}
console.log(samples.size+" distinct finite survey pairs verified");
