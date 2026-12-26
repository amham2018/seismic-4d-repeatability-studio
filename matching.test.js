const {matchFit}=require("./windowing"),assert=require("node:assert/strict");
const b=Array.from({length:160},(_,i)=>[Math.sin(i*i*1.43)]);
const g=[[12,145]], r=7;
const fit=(a,method)=>matchFit(a,b,g,0,r,.001,method);
const delayed=b.map((_,j)=>[-2*(b[j-3]?.[0]||0)]);
for(const method of ["mixed","lag"]){
 const op=fit(delayed,method);
 assert.equal(op.best,r+3);
 assert(Math.abs(op.coefficients[r+3]+2)<.001);
 assert(Math.abs(op.ac[r]-1)<1e-9);
}
for(const method of ["gain","symmetric","hilbert"])assert(Math.abs(fit(b,method).coefficients[r]-1)<.001);
const quadrature=b.map((_,j)=>[Array.from({length:15},(_,p)=>p-7).reduce((a,u)=>a+(u%2?(1+Math.cos(Math.PI*u/8))/(Math.PI*u)*(b[j-u]?.[0]||0):0),0)]);
assert(Math.abs(fit(quadrature,"hilbert").coefficients[8]-(1+Math.cos(Math.PI/8))/Math.PI)<.001);
assert.throws(()=>fit(b.map(()=>[0]),"mixed"));
console.log("Matching tests passed");
