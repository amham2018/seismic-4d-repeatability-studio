function equal(a,b){return a.every((row,j)=>row.every((v,i)=>v===b[j][i]))}
const assert=require("node:assert/strict");
const {geologyNames,geologyAt}=require("./geology");
const {preset,checkedModel,synthPair}=require("./modeling");
for(const kind of ["gas","north"]){
  const reference={...preset(kind),noise:0,drop:0,densityDrop:0,delay:0,loss:0,lag:0,variation:0};
  const signatures=new Set();
  for(const geology of Object.keys(geologyNames)){
    const p=checkedModel({...reference,geology});
    const {a,b}=synthPair(p,22);
    assert(equal(a,b),"No change control "+geology);
    const power=a.reduce((sum,row,j)=>sum+row.reduce((s,v)=>s+v*v,0)*(j+1),0);
    assert(Number.isFinite(power)&&power>0&&!signatures.has(power),geology);
    signatures.add(power);
    if(geology!=="classic"){
      assert(equal(synthPair({...p,seed:43},22).a,a));
      assert.notDeepEqual(synthPair({...p,geoSeed:112},22).a,a);
    }
  }
  assert.throws(()=>checkedModel({...reference,geology:"unknown"}));
  assert.throws(()=>checkedModel({...reference,geology:"arch",spacing:0}));
}
const model=checkedModel({...preset("gas"),geology:"arch",taper:70});
assert(geologyAt(model,.5,.5).scale>geologyAt(model,0,.5).scale);
