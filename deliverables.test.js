const assert=require("node:assert/strict");
const {test}=require("node:test");
const {writeSegy,seismicProduct}=require("./deliverables");
const {segy,pair,readBlock,inspectPair}=require("./reader");
const {gateSamples,bulkAlignment}=require("./science");
const keys=["5/21","5/22","6/21","6/22"];
const a=Array.from({length:100},(_,j)=>Float64Array.from(keys,(_,i)=>j+2*i));
const b=a.map(row=>row.map(z=>z+3));
const spec={a,b,kind:"difference",keys,shift:1,t0:1200,dt:2,coefficients:[.25,.5,.25]};
test("FIR and shift match analysis over true common support",()=>{
  for(const shift of [-3,0,1]){
    const opts={...spec,shift},out=segy(writeSegy(opts)),p=seismicProduct(opts);
    assert.equal(out.t,1200+2*p.start);
    assert.deepEqual(out.keys,keys);
    const {x,y}=gateSamples(a,b,1,[p.start,p.end],shift,spec.coefficients);
    assert.deepEqual(out.data.map(row=>row[1]),Array.from(x,(v,j)=>y[j]-v));
  }
  assert.throws(()=>writeSegy({...spec,t0:1.2}),/integer/);
});
test("File slice reads only selected traces and time samples",async()=>{
  const file=new Blob([writeSegy(spec)]);
  const block=await readBlock(file,{first:2,last:3,start:10,end:32});
  assert.equal(block.t,1222);assert.equal(block.data.length,23);
  assert.deepEqual(block.keys,keys.slice(1,3));
  await assert.rejects(readBlock(file,{last:72}),/Trace range/);
});
test("Unique bin reordering, coordinates, dead headers and duplicate rejection",()=>{
  const file=writeSegy({...spec,kind:"monitor",excluded:[true]});
  const left=segy(file),right=segy(file);
  for(const name of ["keys","dead","coordinates","headers"])right[name].reverse();
  right.data.forEach(row=>row.reverse());
  assert.throws(()=>pair(left,right));
  const mode=pair(left,right,true);
  assert.deepEqual(left.data,right.data);assert.deepEqual(right.order,[4,3,2,1]);
  left.coordinates[1]=[12,3,1];right.coordinates[1]=[14,3,1];
  const audit=inspectPair(left,right,mode,[]);
  assert.equal(audit.mismatch,1);assert.equal(audit.maxOffset,2);
  assert.deepEqual(audit.excluded,[true,false,false,false]);
  left.keys[0]=left.keys[1];
  assert.throws(()=>pair(left,right,true),/Duplicate/);
});
test("Mask removes dead traces from bulk alignment",()=>{
  const x=a.map((_,j)=>[Math.sin(j*.31),100*Math.sin(j*.31)]);
  const y=a.map((_,j)=>[Math.sin((j-2)*.31),100*Math.sin((j+3)*.31)]);
  assert.equal(bulkAlignment(x,y,0,99,5,[false,true]).shift,-2);
});
