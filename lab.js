// A scan is reused for navigation and display changes. Recompute only when
// surveys, window, lag range or applied operator change.
let scanCache=null, labState=null;
const unitLabels={timeBase:"Baseline amplitude",timeMon:"Monitor amplitude",timeDiff:"M − B amplitude",sliceBase:"Baseline amplitude",sliceMon:"Monitor amplitude",sliceDiff:"M − B amplitude",db:"M/B · dB",gain:"Gain · M to B",relative:"ΔΔt · ms",delay:"Delay · ms",amp:"RMS change · %",corr:"Similarity",nrms:"NRMS · %",peak:"Peak XCOR",residual:"Difference RMS"};
const shortNum=x=>Number.isFinite(x)?String(+x.toPrecision(4)):"—";
const spot=i=>grid.volume?"IL "+grid.pairs[i][0]+"   XL "+grid.pairs[i][1]:"Trace "+(i+1);
const gateName=(w,i)=>"W"+(i+1)+"  ·  "+(w.relative||w.surface?referenceLabel(w)+" ":"")+fmt(w.start)+" – "+fmt(w.end)+" ms";
function screening(row,cut){
  if(!row)return "outside coverage";
  if(row.flag!=="ok")return row.flag;
  return row.peak<cut?"low peak": "ok";
}
function resetLab(){
  scanCache=labState=box=null;
  $("stage").value="raw";
  $("attribute").value="relative";
  $("refWindow").replaceChildren();
  $("labWindow").replaceChildren();
}
function syncLab(){
  const {config,results}=winResult;
  const last=$("labWindow").selectedIndex;
  const same=labState?.result===winResult;
  if(!same){
    $("labWindow").replaceChildren(...config.windows.map((w,i)=>new Option(gateName(w,i),i)));
    $("labWindow").selectedIndex=Math.min(results.length-1,last<0?1:last);
    const fitted=!!results[0].operator;
    $("stage").options[1].disabled=!fitted;
    $("stage").value=fitted?"post":"raw";
  }
  const i=+$("labWindow").value,selected=results[i],post=$("stage").value==="post";
  const ref=$("refWindow");
  const multi=results.length>1;
  $("attribute").options[0].disabled=!multi;
  if(!multi&&$("attribute").value==="relative")$("attribute").value="delay";
  if(!same){
    const prev=ref.value;
    ref.replaceChildren(...results.map((row,j)=>new Option("W"+(j+1),j)));
    if(prev&&results[+prev])ref.value=prev;
  }
  for(const option of ref.options)option.disabled=+option.value===i;
  if(multi&&+ref.value===i)ref.value=i?"0":"1";
  $("refLabel").hidden=$("attribute").value!=="relative";
  const radius=+$("lagRadius").value,cut=+$("minPeak").value,attr=$("attribute").value;
  if(scanCache?.selected!==selected||scanCache.radius!==radius||scanCache.post!==post){
    scanCache={selected,radius,post,rows:scanSurvey(A,B,selected,s,dt,radius,post)};
  }
  const {rows}=scanCache;
  let reference=null;
  const refIndex=attr==="relative"?+ref.value:null;
  if(refIndex!==null){
    if(scanCache.refIndex!==refIndex){
      scanCache.reference=scanSurvey(A,B,results[refIndex],s,dt,radius,post);
      scanCache.refIndex=refIndex;
    }
    reference=scanCache.reference;
  }
  function qc(j){
    const reason=typeof surveyAudit!=="undefined"&&surveyAudit?.excluded[j]?"input excluded":screening(rows[j],cut);
    if(!reference||reason!=="ok")return reason;
    const other=screening(reference[j],cut);
    return other==="ok"?"ok":"ref "+other;
  }
  const fixedTime=attr.startsWith("time"),slice=fixedTime||attr.startsWith("slice"),fraction=slice?+$("sliceDepth").value/100:0;
  $("sliceControl").hidden=!slice||fixedTime;
  $("timeControl").hidden=!fixedTime;
  const depth=$("timeDepth");
  depth.min=t0;depth.max=time(m-1);depth.step=dt;
  const timeIndex=clamp(Math.round(((depth.valueAsNumber||0)-t0)/dt),0,m-1);
  depth.value=fmt(time(timeIndex));
  const sliceAt=j=>{
    if(fixedTime)return timeIndex;
    const g=selected.ranges[j];
    return g?Math.round(g[0]+fraction*(g[1]-g[0])):null;
  };
  const values=rows.map((row,j)=>{
    if(slice){
      const t=sliceAt(j);
      if(t===null||surveyAudit?.excluded[j])return null;
      if(attr.endsWith("Base"))return A[t][j];
      const y=monitorValue(B,t,j,s,post?selected.operator.coefficients:null);
      return !Number.isFinite(y)?null:attr.endsWith("Mon")?y:y-A[t][j];
    }
    if(attr==="relative")return qc(j)==="ok"?row.delay-reference[j].delay:null;
    if(attr==="delay"&&qc(j)!=="ok")return null;
    return row?.[attr];
  });
  const sorted=values.filter(Number.isFinite).sort((a,b)=>a-b);
  const signed=slice||["db","gain","relative","delay","amp","corr","peak"].includes(attr);
  const limits=$("clipMap").value;
  let lo=quantile(sorted,limits==="all"?0:.02)??0,hi=quantile(sorted,limits==="all"?1:.98)??1;
  if(limits==="fixed"){
    lo=0;hi=slice?peak:({db:12,gain:2,relative:2*radius*dt,delay:radius*dt,amp:100,corr:1,peak:1,residual:peak,nrms:200})[attr];
  }
  if(signed){hi=Math.max(Math.abs(lo),Math.abs(hi))||1;lo=-hi}
  else if(lo===hi){lo=0;hi=hi||1}
  return {slice,fixedTime,timeIndex,sliceAt,fraction,reference,refIndex,qc,result:winResult,i,selected,post,radius,cut,attr,rows,values,sorted,signed,lo,hi,
    coef:post?selected.operator?.coefficients:null};
}
function renderLab(r,c){
  $("labError").hidden=!!winResult;
  $("labBody").hidden=!winResult;
  if(!winResult){
    $("labError").textContent=$("winMessage").textContent+"  Use Set windows to adjust coverage.";
    return;
  }
  const state=labState=syncLab();
  updateTour(state);
  updateRunBar(state);
  station.render(state);
  const {attr,selected,i,post,radius,cut,values,rows,signed,lo,hi}=state;
  const sorted=box?values.filter((z,j)=>inBox(j)&&Number.isFinite(z)).sort((a,b)=>a-b):state.sorted;
  const areaN=box?rows.filter((_,j)=>inBox(j)).length:n;
  const {il,xl,lines,volume}=grid;
  const coverage=rows.filter(Boolean).length,ok=rows.filter((row,j)=>state.qc(j)==="ok").length;
  const sample=rows[k];
  const flag=surveyAudit?.reasons[k]||screening(sample,cut);
  const picked=selected.ranges[k];
  $("surveyLine").innerHTML="<strong>"+(post?"FIR MATCHED":"BEFORE FIR")+"</strong><span>Bulk shift "+fmt(s*dt)+" ms</span><span>Search ±"+fmt(radius*dt)+" ms</span><span>Coverage "+coverage+" / "+n+"</span><span>"+ok+(state.reference?" delay pairs":" delays")+" accepted</span><span>+Δt = later monitor</span>";
  $("mapName").textContent=(volume?"XL →   IL ↓    ":"Trace →    ")+(state.fixedTime?unitLabels[attr]+" · "+fmt(time(state.timeIndex))+" ms":state.reference?"Δt W"+(i+1)+" − W"+(state.refIndex+1)+" · ms":unitLabels[attr]);
  $("statRange").textContent=(box?"ROI median ":"Median ")+shortNum(quantile(sorted,.5));
  raster($("changeMap"),il.length,xl.length,(y,x)=>{
    const z=values[lines[y][x]];
    return Number.isFinite(z)?color((z-lo)/(hi-lo),+signed):null;
  },c,r,xl,volume?il:[""]);
  const legend=$("legend").children;
  legend[0].textContent=shortNum(lo);
  legend[1].style.background="linear-gradient(90deg,"+ramps[+signed].join(",")+")";
  legend[2].textContent=shortNum(hi);
  const read=index=>spot(index)+(state.slice&&state.sliceAt(index)!=null?" · "+fmt(time(state.sliceAt(index)))+" ms":"")+"  ·  "+unitLabels[attr]+"  "+shortNum(values[index])+"  ·  Δt QC  "+state.qc(index);
  $("mapProbe").textContent=read(k);
  $("changeMap").onpointermove=e=>{
    const el=e.currentTarget,x=Math.floor((e.offsetX-55)*xl.length/(el.clientWidth-78)),y=Math.floor((e.offsetY-12)*il.length/(el.clientHeight-52));
    const j=lines[y]?.[x];
    $("mapProbe").textContent=read(j??k);
  };
  $("changeMap").onpointerleave=()=>$("mapProbe").textContent=read(k);
  $("traceName").textContent=spot(k);
  $("pickStatus").textContent=flag==="ok"?"Δt "+shortNum(sample.delay)+" ms":flag;
  $("monLabel").textContent=post?"Matched monitor":"Monitor";
  $("peakRead").textContent=(state.reference?"Ref Δt "+(screening(state.reference[k],cut)==="ok"?shortNum(state.reference[k].delay)+" ms":"—")+"   ·   ":"")+"Peak r "+shortNum(sample?.peak);
  $("probeSample").textContent=picked?"NRMS "+shortNum(sample.nrms)+"%   ·   RMS change "+shortNum(sample.amp)+"%   ·   r "+shortNum(sample.corr):"No complete window";
  if($("wsLayout").value==="qc"){
  drawPair(state,picked);
  drawFence(state);
  }
  areaTools();
  drawDistribution({...state,sorted});
  $("validCount").textContent=(box?"ROI · ":"")+sorted.length+" / "+areaN+" valid";
  $("quantiles").innerHTML=[5,25,50,75,95].map(p=>"<div>P"+p+"<b>"+shortNum(quantile(sorted,p/100))+"</b></div>").join("");
  const rejected={};
  for(const [idx,row] of rows.entries()){
    if(!inBox(idx))continue;
    const name=state.qc(idx);
    if(name!=="ok")rejected[name]=(rejected[name]||0)+1;
  }
  $("screenRead").textContent=(attr==="delay"||state.reference)?"Delay QC · "+(Object.entries(rejected).map(([k,v])=>k+" "+v).join(" · ")||"All traces accepted"):"Full distribution · color clipping affects map only";
  renderAudit(i);
}
function drawSeries(el,sets,low,high,step,origin,limit,marker){
  const [ctx,w,h]=context(el),width=w-58,height=h-34;
  const count=sets[0].length;
  const X=i=>43+i*width/(count-1),Y=v=>8+(high-v)*height/(high-low);
  ctx.textAlign="right";
  for(const z of [low,(low+high)/2,high]){
    line(ctx,[[43,Y(z)],[w-15,Y(z)]],z===0?"#41607b":"#253c50");
    ctx.fillText(shortNum(z),39,Y(z)+4,37);
  }
  ctx.textAlign="center";
  const ticks=Math.min(4,count-1);
  for(let t=0;t<=ticks;t++){
    const j=Math.round(t*(count-1)/ticks);
    ctx.fillText(fmt(origin+step*j),X(j),h-8,39);
  }
  if(Number.isFinite(marker))line(ctx,[[X(marker),8],[X(marker),h-26]],"#f6b65b",1);
  sets.forEach((set,q)=>{
    ctx.beginPath();ctx.strokeStyle=colors[q];ctx.lineWidth=1.45;
    let gap=true;
    set.forEach((v,j)=>{
      if(!Number.isFinite(v)){gap=true;return}
      if(gap)ctx.moveTo(X(j),Y(v));else ctx.lineTo(X(j),Y(v));
      gap=false;
    });ctx.stroke();
  });
  el.onpointermove=e=>{
    const j=clamp(Math.round((e.offsetX-43)*(count-1)/width),0,count-1);
    $("probeSample").textContent=fmt(origin+step*j)+" ms   "+sets.map((row,i)=>(limit?["B ","M ","Δ "][i]:"r ")+shortNum(row[j])).join("  ");
  };
}
function drawPair(state,g){
  if(!g){
    for(const id of ["wavePair","lagCurve"]){
      const [ctx]=context($(id));ctx.fillText("Outside window coverage",22,40);$(id).onpointermove=null;
    }
    return;
  }
  const {x,y}=gateSamples(A,B,k,g,s,state.coef),delta=y.map((v,i)=>v-x[i]);
  let max=0;
  for(let j=0;j<x.length;j++)max=Math.max(max,Math.abs(x[j]),Math.abs(y[j]),Math.abs(delta[j]));
  max=max||1;
  drawSeries($("wavePair"),[x,y,delta],-max,max,dt,time(g[0]),true);
  const lag=lagAnalysis(x,y,state.radius,dt);
  drawSeries($("lagCurve"),[lag.scores],-1,1,dt,-state.radius*dt,false,lag.delay===null?null:state.radius+lag.delay/dt);
}
function stepLine(inc){
  const [r,c]=current();
  selectLine(clamp((axis?c:r)+inc,0,(axis?grid.xl:grid.il).length-1));
}
function drawFence(state){
  const {coef,selected,post}=state,rad=coef?(coef.length-1)/2:0;
  const mode=$("fenceMode").value, gain=+$("fenceGain").value;
  $("fenceAxis").disabled=!grid.volume;
  $("fenceAxis").selectedIndex=axis;
  $("lineRead").textContent=$("lineLabel").textContent;
  for(const b of document.querySelectorAll(".fence button"))b.disabled=!grid.volume;
  const el=$("fencePlot"),[ctx,w,H]=context(el),left=56,width=w-left-16,height=H-33;
  const count=indices.length,src=document.createElement("canvas");
  src.width=count;src.height=m;
  const pix=src.getContext("2d"),img=pix.createImageData(count,m);
  const samples=(t,i)=>{
    if(surveyAudit?.excluded[i])return NaN;
    if(mode==="base")return A[t][i];
    if(t-s-rad<0||t-s+rad>=m)return NaN;
    let v=B[t-s][i];
    if(coef){
      v=0;
      for(let p=0;p<coef.length;p++)v+=coef[p]*B[t-s+rad-p][i];
    }
    return mode==="monitor"?v:v-A[t][i];
  };
  for(let z=0;z<count;z++){
    const i=indices[z];
    for(let t=0;t<m;t++){
      const a=samples(t,i),o=4*(t*count+z);
      if(!Number.isFinite(a))continue;
      const strength=Math.min(1,Math.abs(a)*gain/peak);
      img.data[o]=243-(a<0?226:40)*strength;
      img.data[o+1]=246-198*strength;
      img.data[o+2]=248-(a<0?71:206)*strength;
      img.data[o+3]=255;
    }
  }
  pix.putImageData(img,0,0);
  ctx.drawImage(src,left,7,width,height);
  const X=z=>left+(z+.5)*width/count,Y=t=>7+(t+.5)*height/m;
  ctx.fillStyle="#00182b55";
  for(let z=0;z<count;z++){
    const range=selected.ranges[indices[z]],x=left+z*width/count;
    if(!range)ctx.fillRect(x,7,width/count,height);
    else{
      ctx.fillRect(x,7,width/count,range[0]*height/m);
      ctx.fillRect(x,7+(range[1]+1)*height/m,width/count,(m-range[1]-1)*height/m);
    }
  }
  for(let q=0;q<2;q++){
    const path=[];
    for(let z=0;z<count;z++){
      const range=selected.ranges[indices[z]];
      if(range)path.push([X(z),Y(range[q])]);
      else if(path.length){line(ctx,path,"#007878",1.7);path.length=0}
    }
    if(path.length)line(ctx,path,"#007878",1.7);
  }
  if(state.slice){
    let last=null;
    indices.forEach((i,z)=>{
      const t=state.sliceAt(i);
      const next=t==null?null:[X(z),Y(t)];
      if(last&&next)line(ctx,[last,next],"#ff972b",2);
      last=next;
    });
  }
  const cursor=X(indices.indexOf(k));
  for(const [color,size] of [["#001828",3],["#ffcc51",1]])line(ctx,[[cursor,7],[cursor,7+height]],color,size);
  ctx.fillStyle="#abbed1";ctx.textAlign="right";
  for(let j=0;j<=4;j++)ctx.fillText(fmt(time((m-1)*j/4)),50,11+height*j/4,47);
  ctx.textAlign="center";
  const nt=Math.min(count-1,Math.max(1,Math.floor(width/85)));
  for(let j=0;j<=nt;j++){
    const z=Math.round((count-1)*j/nt);
    ctx.fillText(grid.volume?grid.pairs[indices[z]][1-axis]:z+1,X(z),H-7,40);
  }
  const at=e=>indices[clamp(Math.floor((e.offsetX-left)*count/width),0,count-1)];
  el.onclick=e=>selectTrace(at(e));
  el.onpointermove=e=>{
    const i=at(e),j=clamp(Math.floor((e.offsetY-7)*m/height),0,m-1);
    $("fenceRead").textContent=spot(i)+"   ·   "+fmt(time(j))+" ms   ·   amplitude "+shortNum(samples(j,i));
  };
  $("fenceRead").textContent="Time (ms)  ·  "+(mode==="base"?"Baseline":post?"Matched FIR":"Before FIR")+"  ·  Gate in teal  ·  Red positive";
}
function drawDistribution({sorted,values,attr}){
  const [c,w,h]=context($("histPlot"));
  if(!sorted.length){c.fillText("No valid values. Review the gate and QC.",15,42);return}
  let lo=sorted[0],hi=sorted.at(-1);
  if(lo===hi){lo-=.5;hi+=.5}
  const bins=Array(36).fill(0),width=w-54,height=h-42,step=width/bins.length;
  const x=z=>36+width*(z-lo)/(hi-lo);
  sorted.forEach(v=>bins[Math.min(35,Math.floor(36*(v-lo)/(hi-lo)))]++);
  const max=Math.max(...bins);
  c.textAlign="right";
  c.fillText(max,32,19);c.fillText("0",32,h-27);
  c.fillStyle=getComputedStyle($("histPlot")).getPropertyValue("--spark").trim()||"#42beb7";
  bins.forEach((n,i)=>{
    c.fillRect(36+i*step,h-28-height*n/max,Math.max(1,step-1),height*n/max);
  });
  c.fillStyle="#a8b7c9";c.textAlign="center";
  for(let j=0;j<=4;j++){
    const z=lo+(hi-lo)*j/4;
    c.fillText(shortNum(z),x(z),h-9,40);
  }
  if(inBox(k)&&Number.isFinite(values[k]))line(c,[[x(values[k]),9],[x(values[k]),h-26]],"#ffbc65",2);
}
function auditRows(){
  const {results,config}=winResult;
  return results.map((row,i)=>{
    const role=!row.operator?{label:"Unfiltered"}:i===+config.train?{label:"Training"}:
      supportCheck(results[+config.train].ranges,row.ranges,(row.operator.coefficients.length-1)/2);
    const delta=[];
    for(const pair of row.rows){
      if(!row.operator||!pair)continue;
      const d=pair[1][0]-pair[0][0];
      if(Number.isFinite(d))delta.push(d);
    }
    delta.sort((a,b)=>a-b);
    return {window:i+1,role,complete:row.rows.filter(Boolean).length,before:row.pooled[0],matched:row.operator?row.pooled[1]:null,
      comparisonTraces:delta.length,improved:delta.filter(d=>d<0).length,medianChangePP:quantile(delta,.5)};
  });
}
function renderAudit(active){
  const {config,results}=winResult;
  const op=results[0].operator;
  $("filterLabel").textContent=op?"W"+(+config.train+1)+"  ·  "+config.phase+"  ·  "+op.coefficients.length+" taps  ·  "+config.damping+"% damping":"No FIR applied";
  const rows=auditRows();
  $("gateTable").innerHTML="<table><thead><tr><th>Window</th><th>Support</th><th>Traces</th><th>NRMS before %</th><th>After %</th><th>Δ pp</th><th>r before</th><th>r after</th><th title='Traces with lower NRMS divided by complete finite pairs'>Improved / valid</th><th>Median Δ pp</th></tr></thead><tbody>"+
    rows.map(({window,role,complete,before,matched,comparisonTraces,improved,medianChangePP},i)=>"<tr class='"+(i===active?"currentGate":"")+"'><td>"+gateName(config.windows[i],i)+"</td><td>"+role.label+(role.overlap?" ("+role.overlap+")":"")+"</td><td>"+complete+"</td><td>"+shortNum(before[0])+"</td><td>"+shortNum(matched?.[0])+"</td><td>"+shortNum(matched?matched[0]-before[0]:null)+"</td><td>"+shortNum(before[2])+"</td><td>"+shortNum(matched?.[2])+"</td><td>"+(comparisonTraces?improved+" / "+comparisonTraces:"—")+"</td><td>"+shortNum(medianChangePP)+"</td></tr>").join("")+"</tbody></table>";
  $("auditNote").textContent=!op?"Select a stable calculation window in 1D matching. Use a separate target to assess generalization.":
    rows.some(x=>x.role.overlap)?"Shared monitor samples can bias validation. Leave at least "+fmt((op.coefficients.length-1)*dt)+" ms of unused samples between windows.":"Assess changes on a disjoint interval. Lower training NRMS alone cannot demonstrate successful equalization.";
}
function scienceRecord(){
  if(!winResult)return null;
  const {config,results,shift}=winResult;
  return {windowSettings:config,bulkShiftSamples:shift,monitorFIR:results[0].operator?.coefficients??null,
    tapConvention:"Increasing lag, center at zero. Positive lag delays monitor.",
    metricOrder:titles,pooledWindows:auditRows()};
}
function runRecord(){
  const {i,post,attr,lo,hi,cut,radius,rows,sorted}=labState;
  const region=labState.values.filter((z,j)=>inBox(j)&&Number.isFinite(z)).sort((a,b)=>a-b);
  const record={version:releaseVersion,model:activeModel,created:new Date().toISOString(),project:projectName,sourceInfo,inputAudit:auditRecord(),seismicOutput:productDescription(labState),sliceTimeMs:labState.fixedTime?time(labState.timeIndex):null,slicePercent:labState.slice&&!labState.fixedTime?labState.fraction*100:null,intervalMs:dt,firstMs:t0,
    samples:m,traces:n,geometry:grid.volume?"ordinal IL/XL":"trace order",...scienceRecord(),displayWindow:i+1,referenceWindow:labState.reference?labState.refIndex+1:null,
    stage:post?"filtered":"before FIR",attribute:attr,mapLimits:[lo,hi],valid:sorted.length,
    xcor:{positive:"monitor later",radiusSamples:radius,minPeak:cut,minimumInterior:8,ambiguityTolerance:.02,
      method:"common support, local means removed, normalized signed maximum, parabolic refinement"},
    delayQC:rows.reduce((acc,row,j)=>{const key=labState.qc(j);acc[key]=(acc[key]||0)+1;return acc},{}),
    regionBounds:box,regionValid:region.length,regionQuantiles:[5,25,50,75,95].map(p=>[p,quantile(region,p/100)]),selectedTrace:k+1,notes:$("notes").value};
  return record;
}
function saveRecord(){
  download("4D-run-W"+(labState.i+1)+".json",JSON.stringify(runRecord(),null,2),"application/json");
}
function activeTable(){
  const {i,selected,rows,post,cut,radius}=labState;
  const out=["Window,Trace,Inline,Crossline,Start_ms,End_ms,Stage,Bulk_shift_ms,Lag_limit_ms,Min_peak,Inside_ROI,Delay_ms,Delay_QC,Peak_r,NRMS_pct,Similarity,RMS_change_pct,Difference_RMS,Reference_window,Reference_delay_ms,Reference_QC,Differential_delay_ms,RMS_ratio_dB,LS_gain_M_to_B,Attribute,Map_value,Slice_ms,Input_QC"];
  rows.forEach((row,j)=>{
    const g=selected.ranges[j],flag=screening(row,cut);
    const ref=labState.reference?.[j],refFlag=screening(ref,cut);
    out.push([i+1,j+1,...(keys[j]?keys[j].split("/"):["",""]),...(g?g.map(time):["",""]),post?"Matched":"Before FIR",s*dt,radius*dt,cut,box?Number(inBox(j)):"",flag==="ok"?row.delay:null,flag,row?.peak,row?.nrms,row?.corr,row?.amp,row?.residual,labState.reference?labState.refIndex+1:null,refFlag==="ok"?ref.delay:null,labState.reference?refFlag:null,labState.reference?labState.values[j]:null,row?.db,row?.gain,labState.attr,labState.values[j],labState.slice&&(labState.fixedTime||g)?time(labState.sliceAt(j)):null,surveyAudit?.reasons[j]]
      .map(z=>typeof z==="number"&&!Number.isFinite(z)?"":z).join(","));
  });
  return out.join("\r\n");
}
function saveLab(){
  download("4D-attributes-W"+(labState.i+1)+".csv",activeTable(),"text/csv");
}
function initLab(){
  for(const id of ["attribute","timeDepth","sliceDepth","refWindow","stage","lagRadius","minPeak","labWindow","clipMap","fenceMode"])$(id).onchange=draw;
  $("fenceAxis").onchange=()=>{
    axis=$("direction").selectedIndex=$("fenceAxis").selectedIndex;
    draw();
  };
  $("fenceGain").oninput=()=>drawFence(labState);
}

// A rectangle restricts descriptive statistics only. Keep the complete map
// scale, filter fit and pooled validation fixed for comparisons between areas.
let box=null;
function inBox(index){
  if(!box)return true;
  const [y,x]=grid.pairs[index];
  return y>=box.y0&&y<=box.y1&&x>=box.x0&&x<=box.x1;
}
function areaTools(){
  const map=$("changeMap");
  const {il,xl}=grid;
  const start=55,top=12,dx=(map.clientWidth-78)/xl.length,dy=(map.clientHeight-52)/il.length;
  const bin=e=>[clamp(Math.floor((e.offsetX-start)/dx),0,xl.length-1),clamp(Math.floor((e.offsetY-top)/dy),0,il.length-1)];
  const overlay=$("boxOutline");
  function outline(x0,y0,x1,y1){
    Object.assign(overlay.style,{display:"block",left:(start+x0*dx)+"px",top:(top+y0*dy)+"px",width:((x1-x0+1)*dx)+"px",height:((y1-y0+1)*dy)+"px"});
  }
  if(box)outline(xl.indexOf(box.x0),il.indexOf(box.y0),xl.indexOf(box.x1),il.indexOf(box.y1));
  else overlay.style.display="none";
  $("clearBox").hidden=!box;
  let anchor;
  map.onpointerdown=e=>{
    if(e.button!==0)return;
    anchor=bin(e);
    map.setPointerCapture(e.pointerId);
  };
  const hover=map.onpointermove;
  map.onpointermove=e=>{
    hover(e);
    if(!anchor)return;
    const [x,y]=bin(e),[a,b]=anchor;
    outline(Math.min(a,x),Math.min(b,y),Math.max(a,x),Math.max(b,y));
  };
  map.onclick=null;
  map.onpointercancel=()=>{anchor=null;draw()};
  map.onpointerup=e=>{
    if(!anchor)return;
    const [x,y]=bin(e),[a,b]=anchor;
    anchor=null;
    if(a!==x||b!==y){
      box={x0:xl[Math.min(a,x)],x1:xl[Math.max(a,x)],y0:il[Math.min(b,y)],y1:il[Math.max(b,y)]};
      draw();
    }else selectTrace(grid.lines[y][x]);
  };
}
const labFields=["timeDepth","sliceDepth","lagRadius","minPeak","attribute","clipMap","fenceMode","fenceGain"];
function saveAnalysis(){
  return {station:station.save(),reference:$("refWindow").value,op:winResult?.results[0].operator??null,box,window:$("labWindow").selectedIndex,
    stage:$("stage").value,interpretation:saveHorizons(),fields:Object.fromEntries(labFields.map(id=>[id,$(id).value]))};
}
function restoreAnalysis(saved){
  if(!saved)return;
  for(const id of labFields)if(saved.fields[id]!=null)$(id).value=saved.fields[id];
  restoreHorizons(saved);
  station.restore(saved.station);
  box=saved.box;
  // A saved operator is restored as coefficients, never silently re-estimated.
  calculate(saved.op);
  if(!winResult)return;
  labState=syncLab();
  $("labWindow").selectedIndex=clamp(saved.window,0,winResult.results.length-1);
  if(saved.reference)$("refWindow").value=saved.reference;
  $("stage").value=saved.op?saved.stage:"raw";
}
