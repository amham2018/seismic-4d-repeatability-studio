// Active aliases let the tracker operate on one horizon while others remain visible.
let horizons=[],activeHorizon,marks=new Map(),pickMeta=new Map();
let picking=false,pickTool="point",anchor=null,stroke=null,serial=0;
const horizonColors=["#ffd349","#19e3ea","#ff668f","#91ea6b","#cf96ff","#ff9954"];
function makeHorizon(name,points=[],meta=[]){
  const color=horizonColors[serial++%horizonColors.length];
  return {name:name||"Horizon "+serial,color,visible:true,locked:false,
    points:new Map(points),meta:new Map(meta),undo:[],redo:[]};
}
function saveHorizons(){
  return {selected:horizons.indexOf(activeHorizon),serial,
    layers:horizons.map(({name,color,visible,locked,points,meta})=>
      ({name,color,visible,locked,points:[...points],meta:[...meta]}))};
}
function restoreHorizons(saved){
  const state=saved.interpretation;
  serial=0;
  if(state?.layers.length){
    horizons=state.layers.map(p=>({...makeHorizon(p.name,p.points,p.meta),color:p.color,visible:p.visible,locked:p.locked}));
    serial=state.serial||horizons.length;
  }else horizons=[makeHorizon(null,saved.marks,saved.pickMeta)];
  selectHorizon(horizons[state?.selected]||horizons[0],false);
}
function editable(){return activeHorizon?.visible&&!activeHorizon.locked}
function selectHorizon(layer,repaint=true){
  activeHorizon=layer;marks=layer.points;pickMeta=layer.meta;
  endSegment();togglePick(picking&&editable());syncMarks();
  if(repaint)draw();
}
function addHorizon(name,points,meta){
  const layer=makeHorizon(name,points,meta);
  const base=layer.name;
  for(let copy=2;horizons.some(item=>item.name===layer.name);copy++)layer.name=base+" ("+copy+")";
  horizons.push(layer);selectHorizon(layer);
}
function showPickDock(open){
  $("pickDock").hidden=!open;
  $("dockPicks").setAttribute("aria-pressed",String(open));draw();
}
function replaceMarks(next,meta){
  if(!editable())return;
  const edits=new Map();
  for(const i of marks.keys())if(!next.has(i))edits.set(i,null);
  for(const [i,j] of next)edits.set(i,{j,meta:meta.get(i)});
  editHorizon(activeHorizon,edits);endSegment();syncMarks();draw();
}
function endSegment(){
  anchor=stroke=null;
  for(const el of plots)el.preview?.getContext("2d").clearRect(0,0,el.preview.width,el.preview.height);
}
function togglePick(value=!picking,tool=pickTool){
  endSegment();
  picking=!!value&&editable();pickTool=tool;
  if(tool==="guide"&&$("snapMode").selectedIndex>=5)$("snapMode").selectedIndex=0;
  for(const b of $("pickModes").children)b.setAttribute("aria-pressed",String(picking&&tool===b.dataset.tool));
  $("sectionDesk").classList.toggle("isPicking",picking);
  $("pickTip").textContent=!editable()?"Select a visible, unlocked horizon.":!picking?
    "P Point · D Draw · G Guided · E Erase":
    ({point:"Click to place or move a pick. Esc stops picking.",draw:"Drag to paint across traces. Release to commit one stroke.",
      guide:"Click a baseline event and move to preview. Click to accept. Right-click to restart.",
      erase:"Drag across traces to remove their active picks. Ctrl+Z restores the stroke."})[tool];
}
function syncMarks(){
  const layer=activeHorizon;
  $("clearMarks").disabled=!editable()||!marks.size;
  $("undoPick").disabled=!editable()||!layer.undo.length;
  $("redoPick").disabled=!editable()||!layer.redo.length;
  $("pickOut").disabled=!marks.size;
  $("autoTrack").disabled=!editable();
  $("trackLineNow").disabled=!editable()||!marks.size;
  for(const button of $("pickModes").children)button.disabled=!editable();
  $("countPicks").textContent=marks.size.toLocaleString()+" picks";
  $("pickName").value=layer.name;$("pickTint").value=layer.color;
  $("pickName").disabled=$("pickTint").disabled=$("removePick").disabled=layer.locked;
  $("horizonList").replaceChildren(...horizons.map(item=>{
    const row=document.createElement("div"),eye=document.createElement("input"),title=document.createElement("button"),lock=document.createElement("button");
    row.className="horizonRow"+(item===layer?" selected":"");
    eye.type="checkbox";eye.checked=item.visible;eye.title="Show "+item.name;eye.setAttribute("aria-label",eye.title);
    eye.onchange=()=>{item.visible=eye.checked;selectHorizon(layer)};
    title.textContent=item.name;title.title=item.name+" · "+item.points.size+" picks";
    title.style.borderLeft="5px solid "+item.color;title.onclick=()=>selectHorizon(item);
    lock.textContent=item.locked?"Unlock":"Lock";lock.title=lock.textContent+" "+item.name;
    lock.setAttribute("aria-pressed",String(item.locked));
    lock.onclick=()=>{item.locked=!item.locked;selectHorizon(layer)};
    row.append(eye,title,lock);return row;
  }));
}
function clearInterpretation(){
  serial=0;horizons=[makeHorizon()];picking=false;pickTool="point";
  selectHorizon(horizons[0],false);hideProbe();
}
function reversePick(redo=false){
  endSegment();replayEdit(activeHorizon,redo);syncMarks();draw();
}
function initHorizonList(){
  $("newHorizon").onclick=()=>{addHorizon();$("pickName").select()};
  $("duplicatePick").onclick=()=>addHorizon(activeHorizon.name+" copy",marks,pickMeta);
  $("removePick").onclick=()=>{
    if(activeHorizon.locked||!confirm("Remove "+activeHorizon.name+" and its picks?"))return;
    horizons.splice(horizons.indexOf(activeHorizon),1);
    if(!horizons.length)horizons.push(makeHorizon());
    selectHorizon(horizons.at(-1));
  };
  $("pickName").onchange=e=>{
    const name=e.target.value.trim();
    if(name&&horizons.every(item=>item===activeHorizon||item.name!==name))activeHorizon.name=name;
    else $("pickTip").textContent="Use a unique, nonempty horizon name.";
    syncMarks();draw();
  };
  $("pickTint").oninput=e=>{activeHorizon.color=e.target.value;syncMarks();draw()};
  $("dockPicks").onclick=()=>showPickDock($("pickDock").hidden);
  $("trackLineNow").onclick=extendLine;
  $("pickSource").onchange=e=>{
    const id=e.target.value;
    if(!id)return;
    const times=id==="bed"?bedPicks:surfaces[id].times;
    importLayer(id==="bed"?"Seabed":surfaces[id].name,times);
    e.target.value="";
  };
  $("horizonFile").onchange=async e=>{
    const file=e.target.files[0],session=horizons;
    e.target.value="";
    if(!file)return;
    try{
      if(file.size>2500000)throw Error("Pick file exceeds 2.5 MB.");
      const text=await file.text();
      if(session===horizons)importLayer(file.name.replace(/\.csv$/i,""),horizon(text,n,keys));
    }catch(err){$("pickTip").textContent=err.message}
  };
  for(const b of $("pickModes").children)b.onclick=()=>togglePick(!picking||pickTool!==b.dataset.tool,b.dataset.tool);
  $("snapMode").onchange=()=>togglePick(true,pickTool==="erase"||(pickTool==="guide"&&$("snapMode").selectedIndex>=5)?"point":pickTool);
}
function refreshSources(){
  const sel=$("pickSource");
  sel.replaceChildren(new Option("From surface…",""));
  for(const id of ["h1","h2"])if(surfaces[id])sel.add(new Option(id.toUpperCase()+" · "+surfaces[id].name,id));
  if(bedPicks)sel.add(new Option("Seabed","bed"));
}
function importLayer(name,times){
  const points=[];
  times.forEach((t,i)=>{
    if(Number.isFinite(t)&&t>=t0&&t<=time(m-1))points.push([i,Math.round((t-t0)/dt)]);
  });
  if(points.length)addHorizon(name,points);
  $("pickTip").textContent=points.length+" picks on the nearest sample · "+(n-points.length)+" missing or outside survey";
}
function exportPicks() {
  const rows = [...marks].sort((a,b)=>a[0]-b[0]).map(([i,j]) =>
    (grid.volume ? keys[i].replace("/",",") : i+1) + "," + time(j));
  download(activeHorizon.name.replace(/[^a-z0-9_-]+/gi,"-")+"-ms.csv",rows.join("\n"),"text/csv");
}
function layoutSections() {
  const q = $("focusPane").selectedIndex;
  plots.forEach((el,i)=>el.parentElement.hidden = !!q && i+1 !== q);
  document.querySelector(".plots").classList.toggle("single",!!q);
  draw();
}
function focusSections() {
  const on = $("sections").classList.toggle("expanded");
  $("expand").textContent = on ? "Exit focus" : "Focus mode";
  draw();
}
function sampleAt(e,el) {
  const top = zoomed ? l : 0, count = zoomed ? h-l+1 : m;
  const y = (e.offsetY-23)/(el.clientHeight-36);
  if (e.offsetX<43 || e.offsetX>=el.clientWidth-9 || y<0 || y>=1) return -1;
  return top + Math.floor(y*count);
}
function pickOptions(){
  return {low:zoomed?l:0,high:zoomed?h:m-1,step:clamp(Math.round(+$("snapRange").value)||4,1,30),
    radius:7,cut:clamp(+$("guideCut").value,0,1)};
}
function extendLine(){
  if(!editable())return;
  const seeds=indices.filter(i=>marks.has(i)).map(i=>[i,marks.get(i)]);
  if(!seeds.length){$("pickTip").textContent="Place a seed on this section first.";return}
  const mode=$("snapMode").selectedIndex;
  const sign=mode===1||mode===3?1:mode===2||mode===4?-1:0;
  const opts={...pickOptions(),mode:"xc",gap:0,sign,smooth:false,threshold:.35};
  try{
    const picks=trackSurface({a:A,lines:[indices],seeds,opts}),edits=new Map();
    for(const p of picks)if(!marks.has(p.i))edits.set(p.i,{j:p.j,meta:{kind:p.kind,corr:p.corr}});
    editHorizon(activeHorizon,edits);endSegment();syncMarks();draw();
    $("pickTip").textContent=edits.size+" new baseline picks · "+(indices.length-seeds.length-edits.size)+" open. Undo reverses this pass.";
  }catch(err){$("pickTip").textContent=err.message}
}
function snapPick(i,j,q,guide=false){
  const mode=$("snapMode").selectedIndex,opts=pickOptions();
  const value=t=>q===0?A[t]?.[i]:B[t-s]?.[i]-(q===2?A[t]?.[i]:0);
  const sign=mode===1||mode===3?1:mode===2||mode===4?-1:0;
  if(guide){
    const hit=snapEvent(A,i,j,sign,opts.step);
    return hit>=opts.low&&hit<=opts.high?hit:null;
  }
  if(mode===0)return Number.isFinite(value(j))?j:null;
  if(mode===3||mode===4){
    const x=indices.indexOf(i);
    for(let d=1;d<indices.length;d++)for(const z of [x-d,x+d]){
      const src=indices[z];
      if(marks.has(src))return followEvent(A,{i:src,j:marks.get(src),sign},i,j,opts)?.j??null;
    }
    return snapPick(i,j,0,true);
  }
  for(let d=0;d<=opts.step;d++)for(const t of [j-d,j+d]){
    if(t<opts.low||t>opts.high)continue;
    const v=value(t),left=value(t-1),right=value(t+1);
    if(mode>=5){
      if(mode===5?left<0&&v>=0:left>0&&v<=0)return t;
    }else if(sign*v>0&&sign*v>sign*left&&sign*v>=sign*right)return t;
  }
  return null;
}
function sectionPoint(e,el){
  const j=sampleAt(e,el);
  if(j<0)return null;
  const i=traceAt(e);
  return {i,x:indices.indexOf(i),j};
}
function guidePath(point){
  if(!anchor||indices[anchor.x]!==anchor.i||anchor.axis!==axis)return new Map();
  return guidedSegment(A,indices,anchor,point,pickOptions(),followEvent);
}
function recordPick(e,el){
  const point=sectionPoint(e,el);
  if(!point)return false;
  if(!picking)return true;
  if(!editable()||pickTool==="draw"||pickTool==="erase")return false;
  const {i,x}=point,guide=pickTool==="guide";
  if(guide&&anchor&&!e.shiftKey&&anchor.axis===axis&&indices[anchor.x]===anchor.i&&x!==anchor.x){
    const segment=guidePath(point);
    if(!segment.has(i)){
      $("pickTip").textContent="Tracking stopped before the cursor. Shorten the segment or Shift-click a new seed.";
      return false;
    }
    editHorizon(activeHorizon,segment);anchor={...point,j:segment.get(i).j,sign:anchor.sign,axis};
  }else{
    const j=snapPick(i,point.j,plots.indexOf(el),guide);
    if(j==null){$("pickTip").textContent="No matching event. Adjust the snap or search range.";return false}
    editHorizon(activeHorizon,new Map([[i,{j}]]));
    if(guide)anchor={i,x,j,axis,sign:eventSign(A,i,j)};
  }
  if(guide)$("pickTip").textContent="Click to extend · Shift-click to restart · Right-click to finish";
  clearPreview();syncMarks();return true;
}
function paintTo(point){
  const {last,q,changes}=stroke,dist=Math.abs(point.x-last.x);
  for(let z=0;z<=dist;z++){
    const x=last.x+Math.sign(point.x-last.x)*z,i=indices[x];
    if(pickTool==="erase"){changes.set(i,null);continue}
    const t=Math.round(last.j+(point.j-last.j)*z/(dist||1));
    const j=snapPick(i,t,q);
    if(j!=null)changes.set(i,{j});
  }
  stroke.last=point;previewChanges(changes);
}
function clearPreview(){
  for(const el of plots)if(el.preview)el.preview.getContext("2d").clearRect(0,0,el.preview.width,el.preview.height);
}
function previewChanges(changes){
  clearPreview();
  for(const el of plots){
    if(el.parentElement.hidden)continue;
    const cv=el.preview,w=el.clientWidth,height=el.clientHeight;
    cv.style.top=el.offsetTop+"px";cv.style.left=el.offsetLeft+"px";
    cv.style.height=height+"px";cv.style.width=w+"px";
    cv.width=w*2;cv.height=height*2;
    const c=cv.getContext("2d");c.scale(2,2);
    const start=zoomed?l:0,end=zoomed?h:m-1;
    c.fillStyle="#ec364c66";
    for(const [i,value] of changes){
      const x=43+(indices.indexOf(i)+.5)*(w-52)/indices.length;
      if(!value){c.fillRect(x-(w-52)/indices.length/2,23,(w-52)/indices.length,height-36);continue}
      const y=23+(value.j-start+.5)*(height-36)/(end-start+1);
      c.beginPath();c.arc(x,y,3,0,Math.PI*2);c.strokeStyle="#0a2031";c.fillStyle=activeHorizon.color;c.fill();c.stroke();
    }
  }
}
function overlayPicks(c,w,height,top,bottom){
  c.save();
  const visible=horizons.filter(layer=>layer.visible&&layer.points.size);
  visible.sort((a,b)=>Number(a===activeHorizon)-Number(b===activeHorizon));
  for(const layer of visible){
    const selected=layer===activeHorizon,points=[];
    let connected=false;
    c.beginPath();
    indices.forEach((i,x)=>{
      const j=layer.points.get(i);
      if(j==null||j<top||j>bottom){connected=false;return}
      const X=43+(x+.5)*w/indices.length,Y=23+(j-top+.5)*height/(bottom-top+1);
      if(connected)c.lineTo(X,Y);else c.moveTo(X,Y);
      points.push({X,Y,i,x});connected=true;
    });
    if(!points.length)continue;
    c.strokeStyle="#091624d9";c.lineWidth=selected?4:3;c.stroke();
    c.lineWidth=selected?2.3:1.6;c.strokeStyle=layer.color;c.stroke();
    for(const {X,Y,i,x} of points){
      const kind=layer.meta.get(i)?.kind;
      if(!$("showNodes").checked&&points.length>1&&
        (layer.points.has(indices[x-1])||layer.points.has(indices[x+1])))continue;
      c.fillStyle=kind==="filled"?"#ff8832":layer.color;
      c.strokeStyle="#152433";c.lineWidth=1;
      c.beginPath();c.arc(X,Y,selected&&!kind?3:1.8,0,Math.PI*2);c.fill();c.stroke();
    }
    const {Y}=points[0],label=layer.name.slice(0,22);
    c.font="bold 11px sans-serif";c.textAlign="left";c.fillStyle="#0b192bed";
    c.fillRect(45,Y-18,c.measureText(label).width+10,15);
    c.fillStyle=layer.color;c.fillText(label,50,Y-7);
  }
  c.restore();
}
function hideProbe(){
  for(const el of plots)el.parentElement.classList.remove("tracking");
  if(!stroke)clearPreview();
  $("probe").textContent="Hover to inspect amplitudes · click to select a trace";
}
function initInterpretation(){
  initHorizonList();
  for(const el of plots){
    const preview=document.createElement("canvas");
    preview.className="pickPreview";preview.setAttribute("aria-hidden","true");
    el.parentElement.append(preview);el.preview=preview;
    el.onpointerleave=hideProbe;
    el.oncontextmenu=e=>{if(picking){e.preventDefault();endSegment();$("pickTip").textContent="Segment ended. Click another seed."}};
    el.onpointerdown=e=>{
      if(!picking||!editable()||e.button!==0||!["draw","erase"].includes(pickTool))return;
      const p=sectionPoint(e,el);
      if(!p)return;
      el.setPointerCapture(e.pointerId);
      stroke={last:p,q:plots.indexOf(el),changes:new Map()};paintTo(p);
    };
    el.onpointercancel=()=>endSegment();
    el.onpointerup=e=>{
      if(!stroke)return;
      const p=sectionPoint(e,el);
      if(p)paintTo(p);
      editHorizon(activeHorizon,stroke.changes);
      endSegment();syncMarks();draw();
    };
    el.onpointermove=e=>{
      const p=sectionPoint(e,el);
      if(!p)return hideProbe();
      const {i,j}=p,a=A[j][i],b=B[j-s]?.[i];
      if(stroke)paintTo(p);
      else if(picking&&pickTool==="guide"&&anchor){
        const path=guidePath(p);
        previewChanges(path);
        $("pickTip").textContent=path.has(i)?path.size+" traces · End XCOR "+path.get(i).meta.corr.toFixed(3)+" · Click to commit":
          "Stopped after "+path.size+" traces · Shift-click for a new seed";
      }
      const fmtAmp=v=>Number.isFinite(v)?v.toPrecision(4):"—";
      $("probe").textContent=spot(i)+" · "+fmt(time(j))+" ms · B "+fmtAmp(a)+"   M "+fmtAmp(b)+"   Δ "+fmtAmp(b-a)+
        (marks.has(i)?" · "+activeHorizon.name+" "+fmt(time(marks.get(i)))+" ms":"");
      for(const pane of plots){
        const box=pane.parentElement;
        box.classList.add("tracking");
        box.style.setProperty("--cx",e.offsetX+"px");
        box.style.setProperty("--cy",(pane.offsetTop+e.offsetY)+"px");
      }
    };
  }
  document.addEventListener("keydown",e=>{
    if(view!=="sections"||document.querySelector("dialog[open]")||e.target.matches("input,textarea,select"))return;
    const key=e.key.toLowerCase();
    if(e.ctrlKey||e.metaKey){
      if(key==="z"||key==="y"){e.preventDefault();reversePick(key==="y"||e.shiftKey)}
      return;
    }
    if(e.altKey)return;
    if(key==="escape"){
      if(picking)togglePick(false);
      else if($("sections").classList.contains("expanded"))focusSections();
    }
    const tool={p:"point",g:"guide",d:"draw",e:"erase"}[key];
    if(tool)togglePick(true,tool);
  });
}
