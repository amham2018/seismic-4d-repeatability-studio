const {test}=require("node:test");
const assert=require("node:assert/strict");
const {scanPair,gatherPair,indexedGrid}=require("./survey-scan");
const {writeSegy}=require("./deliverables");
const settings={start:3,end:128,radius:4,cut:.7};
function makeFile(n,modify=()=>{}){
  const a=Array.from({length:128},(_,j)=>Float32Array.from({length:n},(_,i)=>i+1+j%13));
  const keys=Array.from({length:n},(_,i)=>"100/"+(n-i));
  const raw=writeSegy({a,b:a,kind:"monitor",keys,shift:0,t0:1000,dt:2});
  modify(new DataView(raw));
  return new Blob([raw]);
}
test("Scan rebalances a final singleton and accepts entire dead batches",async()=>{
  const n=Math.floor(250000/126)+1;
  const a=makeFile(n,v=>{for(let i=0;i<n-2;i++)v.setInt16(3600+i*752+28,2)});
  const progress=[],scan=await scanPair([a,a],settings,x=>progress.push(x));
  assert.deepEqual(progress,[n-2,n]);assert.equal(scan.grid.index[0],n-1);
  assert.equal(scan.live,2);assert.equal(scan.pooled,0);assert.equal(scan.time,1004);
  const pair=await gatherPair([a,a],settings,[0,n-2,n-1]);
  assert.deepEqual(pair.audit.sourceTraces,[1,n-1,n]);
  assert.equal(pair.a[0][2],n+2);assert.equal(pair.a.length,126);
  await assert.rejects(gatherPair([a,a],settings,[4,2]),/selection/);
});
test("No map from duplicate, incomplete or misregistered bins",async()=>{
  assert.throws(()=>indexedGrid([1,1,2,2],[1,1,1,2]),/Duplicate/);
  assert.throws(()=>indexedGrid([1,1,2],[1,2,2]),/rectangular/);
  const base=makeFile(8);
  await assert.rejects(scanPair([base,makeFile(8,v=>v.setInt32(3788,555))],settings),/differs/);
  await assert.rejects(scanPair([base,base],{...settings,end:129}),/samples/);
  await assert.rejects(scanPair([base,makeFile(8,v=>v.setInt16(3708,50))],settings),/delay/);
});
test("Long SEG-Y records are read in bounded batches beyond 128 MB",async()=>{
  const n=17000,m=2048,stride=240+4*m;
  let largest=0,bytes=0;
  const file={size:3600+n*stride,slice(start,end){
    largest=Math.max(largest,end-start);bytes+=end-start;
    const v=new DataView(new ArrayBuffer(end-start));
    if(!start){
      v.setUint16(3216,2000);v.setUint16(3220,m);v.setUint16(3224,5);
    }else{
      assert.equal((start-3600)%stride,0);
      for(let p=0;p<v.byteLength;p+=stride)v.setFloat32(p+240+4*2030,1);
    }
    return {arrayBuffer:async()=>v.buffer};
  }};
  const result=await scanPair([file,file],{...settings,start:2017,end:2048});
  assert.ok(file.size>128000000);assert.ok(largest<=8000000);
  assert.equal(bytes,file.size*2);assert.equal(result.live,n);
  assert.equal(result.time,4032);assert.equal(result.pooled,0);
  assert.equal(result.grid.index,null);
});
