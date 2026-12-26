const test=require("node:test"),assert=require("node:assert/strict");
const {connectedBodies}=require("./bodies");
test("Bodies respect bin order, sign, missing data, extent and diagonals",()=>{
 const grid=[[7,2,0],[4,3,6],[5,8,1]],values=[-5,4,3,null,2,-4,-2,7,NaN];
 const groups=connectedBodies(grid,values,2,2);
 assert.deepEqual(groups.map(g=>[g.ids.length,g.peak,g.mean]),[[3,7,4],[2,0,-3.5]]);
 assert.equal(connectedBodies(grid,values,2,1,"negative").length,2);
 assert.equal(connectedBodies(grid,values,2,1,"positive").length,2);
 assert.throws(()=>connectedBodies(grid,values,-1,2));
});
