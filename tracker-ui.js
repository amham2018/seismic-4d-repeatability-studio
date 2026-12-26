function pickColor(kind){
  return kind==="filled"?"#ff8832":!kind||kind==="seed"?"#ffce47":"#20e6f2";
}
function openTracker(){
  if(!editable()){
    showPickDock(true);
    $("pickTip").textContent="Select a visible, unlocked horizon or create a new one before tracking.";
    return;
  }
  const dialog=$("tracker"),mode=$("trackMode"),scope=$("trackScope"),guide=$("trackGuide");
  const status=$("trackStatus"),plan=$("trackPlan"),slice=$("trackSlice");
  const line=indices.slice(),isCross=axis===1,seedsInView=new Map(marks);
  let row=grid.il.indexOf(grid.pairs[k][0]),col=grid.xl.indexOf(grid.pairs[k][1]);
  let job=null,preview=null,lookup=new Map(),lines=[];
  scope.options[0].disabled=!grid.volume;
  scope.value=grid.volume?"volume":"line";
  mode.value=marks.size?"xc":"bed";
  guide.value="";
  for(const option of guide.options){
    option.disabled=option.value==="bed"?!bedPicks:!!option.value&&!surfaces[option.value];
  }
  $("trackLow").value=time(zoomed?l:0);
  $("trackHigh").value=time(zoomed?h:m-1);
  $("trackGrid").textContent=grid.il.length+" × "+grid.xl.length+" bins · "+marks.size+" current picks";
  function stop(){
    job?.terminate();job=null;
    $("trackRun").disabled=false;
  }
  function drawPreview(){
    const lineOnly=scope.value==="line";
    const section=lineOnly?line:isCross?grid.lines.map(r=>r[col]):grid.lines[row];
    const current=lineOnly?section.indexOf(k):isCross?row:col;
    const i=section[current],pick=lookup.get(i);
    $("trackLine").textContent=grid.volume?(isCross?"XL "+grid.pairs[i][1]:"IL "+grid.pairs[i][0]):"Section";
    $("trackProbe").textContent=spot(i)+" · "+(pick?fmt(time(pick.j))+" ms · "+pick.kind+
      (Number.isFinite(pick.corr)?" · XCOR "+pick.corr.toFixed(3):""):"No pick")+
      (lineOnly?"":" · Click map to inspect");
    const width=lines[0].length,height=lines.length;
    plan.width=Math.min(1500,Math.max(600,width));plan.height=Math.min(800,Math.max(220,height));
    const c=plan.getContext("2d"),dx=plan.width/width,dy=plan.height/height;
    c.fillStyle="#10263a";c.fillRect(0,0,plan.width,plan.height);
    const attr=$("trackMap").value;
    let lo=m,hi=0;
    for(const p of lookup.values()){lo=Math.min(lo,p.j);hi=Math.max(hi,p.j)}
    $("trackLegend").textContent=attr==="time"&&lookup.size?"Blue "+fmt(time(lo))+" → gold "+fmt(time(hi))+" ms":
      attr==="quality"?"Red 0 → cyan 1 · orange fill":"Yellow seed · cyan event · orange fill";
    lines.forEach((r,y)=>r.forEach((q,x)=>{
      const p=lookup.get(q);
      if(!p)return;
      const f=(p.j-lo)/Math.max(1,hi-lo);
      c.fillStyle=attr==="time"?"hsl("+(218-176*f)+" 70% "+(43+16*f)+"%)":
        attr==="quality"&&p.corr!=null?"hsl("+180*p.corr+" 78% 50%)":pickColor(p.kind);
      c.fillRect(x*dx,y*dy,Math.ceil(dx),Math.ceil(dy));
    }));
    c.globalAlpha=1;c.fillStyle="#fffc";
    if(!lineOnly)c.fillRect(0,(row+.5)*dy,plan.width,2);
    c.fillRect(((lineOnly?current:col)+.5)*dx,0,2,plan.height);
    slice.width=Math.min(1500,Math.max(700,section.length));slice.height=Math.min(850,Math.max(280,m));
    const ctx=slice.getContext("2d"),w=slice.width,hgt=slice.height,img=ctx.createImageData(w,hgt);
    for(let x=0;x<w;x++){
      const q=section[Math.floor(x*section.length/w)];
      for(let y=0;y<hgt;y++){
        const v=Math.max(-1,Math.min(1,A[Math.floor(y*m/hgt)][q]/peak)),d=220*(1-Math.abs(v));
        img.data.set(v>0?[d+155*v,d+35*v,d+22*v,255]:[d-22*v,d-55*v,d-110*v,255],4*(y*w+x));
      }
    }
    ctx.putImageData(img,0,0);
    ctx.fillStyle="#021a3866";
    const from=($("trackLow").valueAsNumber-t0)/dt,to=($("trackHigh").valueAsNumber-t0)/dt;
    ctx.fillRect(0,0,w,from*hgt/m);ctx.fillRect(0,(to+1)*hgt/m,w,hgt);
    section.forEach((q,x)=>{
      const p=lookup.get(q);
      if(!p)return;
      const X=(x+.5)*w/section.length,Y=(p.j+.5)*hgt/m;
      ctx.fillStyle=pickColor(p.kind);ctx.strokeStyle="#082032";
      ctx.beginPath();ctx.arc(X,Y,p.kind==="seed"?5:3,0,2*Math.PI);ctx.fill();ctx.stroke();
    });
  }
  function ready(ok){
    for(const id of ["trackAccept","trackWindows","trackCSV"])$(id).disabled=!ok;
  }
  function reset(){
    stop();ready(false);preview=null;
    lines=scope.value==="line"?[line]:grid.lines;
    lookup=new Map([...seedsInView].map(([i,j])=>[i,{i,j,kind:"seed"}]));
    const bed=mode.value==="bed",fill=mode.value==="fill";
    $("trackThreshold").parentElement.hidden=!bed;
    $("trackSmooth").parentElement.hidden=fill;
    $("trackFill").parentElement.hidden=scope.value==="line"||!+$("trackGap").value;
    guide.parentElement.hidden=bed;
    for(const id of ["trackCut","trackRadius","trackSign"])$(id).parentElement.hidden=fill;
    slice.style.cursor=bed?"default":"crosshair";
    $("trackGrid").textContent=grid.il.length+" × "+grid.xl.length+" bins · "+seedsInView.size+" input picks";
    $("trackHelp").textContent=(bed?
      "Restrict the gate to the expected seabed. The first qualifying extremum must match a neighbor. Check for water noise and early multiples. Accept replaces picks in scope.":
      fill?"Click the section to add seeds. Bridge gaps between picks in four directions or inside nearby triangles. The maximum step limits dip. No edge extrapolation.":
      "Click the preview section to seed a baseline event. The tracker keeps seeds fixed and follows matching extrema. A guide shifts the search by its local dip.")+
      " Set max gap to 0 to leave holes open.";
    status.textContent="Preview to calculate coverage. Changes can be undone in Sections.";
    drawPreview();
  }
  function run(){
    reset();
    const value=id=>$("track"+id).valueAsNumber;
    const opts={mode:mode.value,low:Math.ceil((value("Low")-t0)/dt-1e-7),high:Math.floor((value("High")-t0)/dt+1e-7),
      step:value("Step"),radius:value("Radius"),sign:+$("trackSign").value,cut:value("Cut"),
      gap:value("Gap"),threshold:mode.value==="bed"?value("Threshold")/100:.35,
      triangles:$("trackFill").value==="tri",smooth:$("trackSmooth").value==="yes"};
    if(opts.mode==="fill"){opts.cut=0;opts.radius=1}
    for(const el of $("trackFields").querySelectorAll("input")){
      if(!el.parentElement.hidden&&(!el.checkValidity()||!Number.isFinite(el.valueAsNumber))){
        status.textContent="Check "+el.parentElement.textContent+".";return;
      }
    }
    if(opts.mode==="fill"&&!opts.gap){status.textContent="Set max gap to at least one bin.";return}
    const guideTimes=opts.mode==="bed"?null:guide.value==="bed"?bedPicks:surfaces[guide.value]?.times;
    const offsets=guideTimes?.map(t=>Number.isFinite(t)?(t-t0)/dt:null);
    const seeds=opts.mode==="bed"?[]:[...seedsInView];
    status.textContent="Tracking baseline…";$("trackRun").disabled=true;
    try{
      job=new Worker("tracking.js?v="+releaseVersion);
      job.onerror=()=>{stop();status.textContent="Tracker failed to start. Reload the hosted studio."};
      job.onmessage=({data})=>{
        stop();
        if(data.error){status.textContent=data.error;return}
        preview=data.picks;lookup=new Map(preview.map(p=>[p.i,p]));
        const total=lines.length*lines[0].length;
        const filled=preview.filter(p=>p.kind==="filled").length;
        const measured=preview.filter(p=>Number.isFinite(p.corr));
        const mean=measured.length?measured.reduce((a,p)=>a+p.corr,0)/measured.length:null;
        status.textContent=preview.length+" / "+total+" bins · "+measured.length+" events · "+filled+" filled · "+
          (total-preview.length)+" open"+(mean!==null?" · Mean local XCOR "+mean.toFixed(3):"");
        if(!preview.length)status.textContent+=" · Check the time range, polarity and seeds.";
        ready(preview.length>0);drawPreview();
      };
      job.postMessage({a:A,lines,seeds,guide:offsets,opts});
    }catch(err){stop();status.textContent=err.message}
  }
  function accept(windows){
    if(!preview?.length)return;
    const next=new Map(marks),meta=new Map(pickMeta);
    if(mode.value==="bed")for(const r of lines)for(const i of r){next.delete(i);meta.delete(i)}
    for(const p of preview){
      if(p.kind==="seed"&&next.get(p.i)!==p.j)meta.delete(p.i);
      next.set(p.i,p.j);
      if(p.kind!=="seed")meta.set(p.i,{kind:p.kind,corr:p.corr});
    }
    replaceMarks(next,meta);togglePick(false);dialog.close();
    if(windows){
      $("editWindows").click();
      if(mode.value==="bed"){
        clearPicks(Array.from({length:n},(_,i)=>lookup.has(i)?time(lookup.get(i).j):null));
        const sel=$("winList").querySelector("select");
        sel.value="bed";sel.onchange();
      }
    }
  }
  slice.onclick=e=>{
    if(mode.value==="bed")return;
    const section=scope.value==="line"?line:isCross?grid.lines.map(r=>r[col]):grid.lines[row];
    const x=clamp(Math.floor(e.offsetX*section.length/slice.clientWidth),0,section.length-1);
    const i=section[x],j=Math.floor(e.offsetY*m/slice.clientHeight);
    const hit=mode.value==="fill"?j:snapEvent(A,i,j,+$("trackSign").value,5);
    if(hit==null||time(hit)<$("trackLow").valueAsNumber||time(hit)>$("trackHigh").valueAsNumber){
      status.textContent="Choose an event inside the gate or adjust polarity.";return;
    }
    seedsInView.set(i,hit);reset();
    status.textContent="Seed at "+spot(i)+" · "+fmt(time(hit))+" ms. Preview to track.";
  };
  $("trackMap").onchange=drawPreview;
  plan.onclick=e=>{
    if(scope.value==="line")return;
    row=clamp(Math.floor(e.offsetY*grid.il.length/plan.clientHeight),0,grid.il.length-1);
    col=clamp(Math.floor(e.offsetX*grid.xl.length/plan.clientWidth),0,grid.xl.length-1);
    drawPreview();
  };
  $("trackCSV").onclick=()=>{
    const rows=preview.map(p=>[p.i+1,...(grid.volume?grid.pairs[p.i]:["",""]),time(p.j),p.kind,p.corr??""].join(","));
    download("tracking-qc.csv",["trace,inline,crossline,time_ms,source,local_xcor",...rows].join("\n"),"text/csv");
  };
  $("trackFields").oninput=reset;
  mode.onchange=()=>{if(mode.value==="fill"&&!+$("trackGap").value)$("trackGap").value=6;reset()};
  $("trackRun").onclick=run;
  $("trackAccept").onclick=()=>accept(false);
  $("trackWindows").onclick=()=>accept(true);
  dialog.onclose=stop;
  dialog.showModal();reset();
}
