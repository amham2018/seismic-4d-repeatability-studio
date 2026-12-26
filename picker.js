// Section edits are sparse patches in acquisition order. An entire stroke is one edit.
function editHorizon(layer,changes){
  if(layer.locked||!layer.visible)return;
  const patch=[];
  for(const [i,v] of changes){
    const j=layer.points.get(i),meta=layer.meta.get(i);
    if(j===v?.j&&meta===v?.meta)continue;
    patch.push([i,j===undefined?null:{j,meta},v]);
  }
  if(!patch.length)return;
  applyPatch(layer,patch,2);
  layer.undo.push(patch);
  if(layer.undo.length>100)layer.undo.shift();
  layer.redo.length=0;
}
function applyPatch(layer,patch,column){
  for(const entry of patch){
    const i=entry[0],v=entry[column];
    if(v==null)layer.points.delete(i);else layer.points.set(i,v.j);
    if(v?.meta)layer.meta.set(i,v.meta);else layer.meta.delete(i);
  }
}
function replayEdit(layer,redo){
  if(layer.locked||!layer.visible)return;
  const patch=(redo?layer.redo:layer.undo).pop();
  if(!patch)return;
  applyPatch(layer,patch,redo?2:1);
  (redo?layer.undo:layer.redo).push(patch);
}
// Do not jump across a missing or low-correlation trace. Every step must pass.
function guidedSegment(a,line,from,to,options,follow){
  const changes=new Map(),dir=Math.sign(to.x-from.x);
  let source={i:line[from.x],j:from.j,sign:from.sign};
  if(!dir)return changes;
  for(let x=from.x+dir;;x+=dir){
    const expected=source.j+(to.j-source.j)/(Math.abs(to.x-x)+1);
    const hit=follow(a,source,line[x],expected,options);
    if(!hit||Math.abs(hit.j-source.j)>options.step)break;
    changes.set(line[x],{j:hit.j,meta:{kind:"tracked",corr:hit.corr}});
    source=hit;
    if(x===to.x)break;
  }
  return changes;
}
if(typeof module!=="undefined")module.exports={editHorizon,replayEdit,guidedSegment};
