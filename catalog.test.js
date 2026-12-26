const {geologyAt}=require("./geology");
const assert=require("node:assert/strict");
const {preset,checkedModel,synthPair,makeCatalog,gasPhysics,targetWeight}=require("./modeling");
const {lagAnalysis}=require("./science");
const list=makeCatalog(preset),ids=new Set(),samples=new Set();
assert.equal(list.length,134);
for(const {id,params} of list){
  assert(!ids.has(id));ids.add(id);
  assert.deepEqual(checkedModel(JSON.parse(JSON.stringify(params))),params);
  if(params.demoId)assert.equal(checkedModel({...params,seed:params.seed+1}).demoId,undefined);
  const {a,b,keys}=synthPair(params);
  assert.equal(a.length,b.length);
  assert.equal(keys.length,a[0].length);
  let power=0,highest=0,index=0;
  const rms=new Float64Array(keys.length);
  for(let j=0;j<a.length;j++){
    for(let i=0;i<keys.length;i++){
      const d=(a[j][i]-b[j][i])**2;
      power+=d;
      if(j>=130&&j<=224)rms[i]+=d;
    }
  }
  assert(Number.isFinite(power)&&power>0,id);
  assert(!samples.has(power),"Duplicate response "+id);
  samples.add(power);
  rms.forEach((v,i)=>{if(v>highest){index=i;highest=v}});
  if(params.kind==="gas"){
    const section=rows=>rows.slice(240,333).map(row=>row[index]);
    const lag=lagAnalysis(section(a),section(b),12,2);
    assert.equal(lag.flag,"ok",id);
    const w=targetWeight(params,index%96/96,Math.floor(index/96)/56);
    const scale=params.geology?geologyAt(params,index%96/96,Math.floor(index/96)/56).scale:1;
    const target=gasPhysics(params,w,scale).twt-gasPhysics(params,0,scale).twt;
    assert(Math.abs(lag.delay-target)<.40,id+" "+lag.delay+" vs "+target);
  }
}
console.log(samples.size+" distinct finite survey pairs verified");
