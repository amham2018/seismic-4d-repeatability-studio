// The last overview lives independently of the active project. Local File
// references allow arbitrary sections to be reread without retaining amplitudes.
let navigatorSession;
function launchScan(fromImport=false){
  navigatorSession??=createSurveyNavigator();
  navigatorSession.open(fromImport);
}
function createSurveyNavigator(){
  const modal=$("scanDesk"),map=$("scanMap"),section=$("scanSection");
  const controls=["scanStart","scanEnd","scanRadius","scanCut"];
  const labels={nrms:"NRMS (%)",residual:"Difference RMS",delay:"Delay (ms)",amp:"RMS change (%)",corr:"Zero-lag similarity",peak:"Peak XCOR"};
  for(const [id,label] of Object.entries(labels))$("scanAttribute").add(new Option(label,id));
  for(const [id,source] of [["scanRadius","lagRadius"],["scanCut","minPeak"]])
    for(const opt of $(source).options)$(id).add(new Option(opt.text,opt.value));
  let files,settings,scan,job,preview,profile,frame,selection,focus,drag,scale,sourceName;
  const recent=new Map();
  const attr=()=>$("scanAttribute").value;
  const cell=(x,y)=>scan.grid.index?.[y*scan.grid.width+x]??x;
  const identify=i=>scan.grid.index?"IL "+scan.il[i]+" / XL "+scan.xl[i]:"Trace "+(i+1);
  const count=b=>(b.x1-b.x0+1)*(b.y1-b.y0+1);
  const extent=()=>({x0:0,x1:scan.grid.width-1,y0:0,y1:scan.grid.height-1});
  const boxOf=(a,b)=>({x0:Math.min(a.x,b.x),x1:Math.max(a.x,b.x),y0:Math.min(a.y,b.y),y1:Math.max(a.y,b.y)});
  function status(text,error=false){
    $("scanStatus").textContent=text;$("scanStatus").classList.toggle("error",error);
  }
  function summary(){
    return scan.live.toLocaleString()+" live / "+scan.n.toLocaleString()+" traces · "+scan.count+" samples · "+
      fmt(scan.time)+"–"+fmt(scan.time+(scan.count-1)*scan.dt)+" ms · "+scan.dt+" ms sampling";
  }
  function busy(value){
    for(const id of [...controls,"scanGo","scanFiles","scanOpen","scanCSV"])$(id).disabled=value;
    $("scanStop").disabled=!value;
    if(!value&&scan)showSelection();
  }
  function cancel(){
    job?.terminate();job=null;busy(false);
  }
  function haltPreview(){
    preview?.terminate();preview=null;profile=null;
  }
  modal.onclose=()=>{cancel();haltPreview();drag=null};
  $("scanClear").onclick=()=>{
    recent.clear();cancel();haltPreview();files=scan=scale=selection=frame=focus=null;
    $("scanBody").hidden=true;$("scanSource").textContent="";
    for(const id of ["scanMap","scanSection"])$(id).width=1;
    modal.close();
  };
  $("scanClose").onclick=()=>modal.close();
  $("scanFiles").onclick=()=>{modal.close();$("modal").showModal()};
  $("scanStop").onclick=()=>{cancel();status("Canceled. The active project is unchanged.")};
  for(const id of controls)$(id).oninput=()=>{
    scan=null;haltPreview();$("scanBody").hidden=true;$("scanProgress").value=0;
    status("Run the scan to apply these settings.");
  };
  function request(ids){
    const worker=new Worker("survey-scan.js?v="+releaseVersion);
    job=worker;busy(true);
    worker.onerror=()=>{cancel();status("Could not run the survey worker.",true)};
    worker.onmessage=({data})=>{
      if(job!==worker)return;
      if(data.done){
        $("scanProgress").value=data.done/data.total;
        status("Reading paired traces · "+data.done.toLocaleString()+" / "+data.total.toLocaleString());
        return;
      }
      cancel();
      if(data.error){status(data.error,true);return}
      if(data.block){
        const block=data.block;
        status(summary());
        if(!confirm("Open "+block.keys.length+" traces in 4D analysis? This replaces the current project. Save any work in Projects first."))return;
        keys=block.keys;
        sourceInfo="Survey scan · "+block.audit.mode+" · "+sourceName;
        loadPair(block.a,block.b,block.dt,block.first,sourceName,null,null,block.audit);
        $("source").textContent=block.audit.mode;
        const chosen=ids.indexOf(cell(focus.x,focus.y));
        if(chosen>=0)selectTrace(chosen);
        modal.close();return;
      }
      scan=data.scan;scan.completedUTC=new Date().toISOString();frame=extent();selection=null;
      $("scanBody").hidden=false;$("scanProgress").value=1;
      $("scanDirection").disabled=scan.grid.width===1||scan.grid.height===1;
      $("scanDirection").selectedIndex=scan.grid.width===1?1:0;
      $("scanShape").textContent=scan.grid.index?scan.grid.height+" IL × "+scan.grid.width+" XL":"Trace order";
      $("scanWarning").textContent=(scan.grid.index?"Ordinal IL/XL grid. ":"No IL/XL index. Check trace order. ")+
        scan.compared.toLocaleString()+" / "+scan.n.toLocaleString()+" CDP positions compared. Verify CRS, polarity and datum independently.";
      status(summary());scaleMap();jumpPeak();
    };
    worker.postMessage({files,settings:{...settings,attribute:attr()},ids});
  }
  function run(){
    recent.clear();haltPreview();scan=null;$("scanBody").hidden=true;
    settings={start:$("scanStart").valueAsNumber,end:$("scanEnd").valueAsNumber,
      radius:+$("scanRadius").value,cut:+$("scanCut").value};
    $("scanProgress").value=0;status("Checking SEG-Y headers…");
    request(null);
  }
  $("scanGo").onclick=run;
  async function open(fromImport){
    if(!fromImport&&files){
      modal.showModal();
      if(scan){status(summary());drawMap();showBin();readSection()}
      return;
    }
    const inputs=[$("base").files[0],$("mon").files[0]];
    let first=1,last;
    if(fromImport){
      if(!inputs.every(f=>f&&/\.se?gy$/i.test(f.name))){
        $("error").textContent="Choose a baseline and a monitor SEG-Y file.";return;
      }
      if($("engine").selectedIndex){$("error").textContent="Choose seismic amplitudes for a survey scan.";return}
      first=$("block-start").valueAsNumber||1;
      last=$("block-end").valueAsNumber;
      $("modal").close();
    }else if(activeModel){
      for(const [i,data] of [A,B].entries()){
        const buffer=writeSegy({a:data,b:data,kind:"monitor",keys,shift:0,dt,t0});
        inputs[i]=new File([buffer],i?"monitor.sgy":"baseline.sgy");
      }
    }else{
      $("modal").showModal();return;
    }
    recent.clear();files=inputs;
    sourceName=fromImport?files.map(f=>f.name).join(" / "):"Synthetic · "+projectName;
    $("scanSource").textContent=sourceName;
    $("scanRadius").value=$("lagRadius").value;$("scanCut").value=$("minPeak").value;
    $("scanStart").value=first;$("scanEnd").value="";
    $("scanAttribute").value="nrms";$("scanVintage").selectedIndex=3;
    scan=null;$("scanBody").hidden=true;modal.showModal();$("scanGo").disabled=true;status("Reading headers…");
    try{
      const v=new DataView(await files[0].slice(0,3600).arrayBuffer());
      if(!modal.open||files!==inputs)return;
      $("scanEnd").value=last||v.getUint16(3220);run();
    }catch(err){busy(false);status(err.message,true)}
  }
  function scaleMap(){
    const values=scan[attr()],sorted=values.filter(Number.isFinite).sort();
    const signed=["delay","amp","corr","peak"].includes(attr());
    const limit=Math.max(Math.abs(quantile(sorted,.02)||0),Math.abs(quantile(sorted,.98)||0))||1;
    scale={lo:signed?-limit:0,hi:limit,palette:Array.from({length:256},(_,i)=>color(i/255,+signed))};
    const legend=$("scanScale").children;
    legend[0].textContent=shortNum(scale.lo);legend[2].textContent=shortNum(limit);
    legend[1].style.background="linear-gradient(90deg,"+ramps[+signed].join(",")+")";
    properties("scanStats",[["Pooled NRMS",shortNum(scan.pooled)+"%"],["Excluded pairs",scan.n-scan.live],
      ["Accepted delays",scan.flag.reduce((s,v)=>s+Number(v===0),0).toLocaleString()],
      ["Map values",sorted.length.toLocaleString()],["P10 / P50 / P90",[.1,.5,.9].map(p=>shortNum(quantile(sorted,p))).join(" / ")]]);
  }
  function jumpPeak(){
    let max=-1;
    for(let y=frame.y0;y<=frame.y1;y++)for(let x=frame.x0;x<=frame.x1;x++){
      const value=Math.abs(scan[attr()][cell(x,y)]);
      if(value>max){max=value;focus={x,y}}
    }
    if(max<0)focus={x:frame.x0,y:frame.y0};
    showBin();drawMap();readSection();
  }
  function showBin(){
    const i=cell(focus.x,focus.y);
    properties("scanBin",[["Position",identify(i)],["Source trace",i+1],["NRMS",shortNum(scan.nrms[i])],
      ["Similarity",shortNum(scan.corr[i])],["Delay (ms)",shortNum(scan.delay[i])],["Delay QC",scan.flags[scan.flag[i]]]]);
    $("scanHover").textContent=identify(i)+" · "+labels[attr()]+" "+shortNum(scan[attr()][i]);
  }
  function drawMap(){
    const cols=frame.x1-frame.x0+1,rows=frame.y1-frame.y0+1;
    const nx=Math.min(1200,cols),ny=Math.min(600,rows);
    const reduced=new Float64Array(nx*ny).fill(NaN);
    for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){
      const j=Math.floor(y*ny/rows)*nx+Math.floor(x*nx/cols),v=scan[attr()][cell(x+frame.x0,y+frame.y0)];
      if(!Number.isFinite(reduced[j])||Math.abs(v)>Math.abs(reduced[j]))reduced[j]=v;
    }
    $("scanAxis").textContent=(scan.grid.index?"XL →   IL ↓":"Trace →")+(nx<cols||ny<rows?" · max |value| per tile":"");
    const xlabels=Array.from({length:nx},(_,i)=>{
      const q=cell(frame.x0+Math.floor(i*cols/nx),frame.y0);return scan.grid.index?scan.xl[q]:q+1;
    });
    const ylabels=Array.from({length:ny},(_,i)=>scan.grid.index?scan.il[cell(frame.x0,frame.y0+Math.floor(i*rows/ny))]:"");
    raster(map,ny,nx,(y,x)=>{
      const v=reduced[y*nx+x];
      return Number.isFinite(v)?scale.palette[clamp(Math.round((v-scale.lo)*255/(scale.hi-scale.lo)),0,255)]:null;
    },(focus.x-frame.x0+.5)*nx/cols-.5,(focus.y-frame.y0+.5)*ny/rows-.5,xlabels,ylabels);
    map.onclick=null;showSelection();
  }
  function showSelection(){
    const rect=$("scanRect"),box=selection||frame;
    rect.hidden=!selection;
    if(selection){
      const dx=(map.clientWidth-78)/(frame.x1-frame.x0+1),dy=(map.clientHeight-52)/(frame.y1-frame.y0+1);
      Object.assign(rect.style,{left:55+(box.x0-frame.x0)*dx+"px",top:12+(box.y0-frame.y0)*dy+"px",
        width:(box.x1-box.x0+1)*dx+"px",height:(box.y1-box.y0+1)*dy+"px"});
    }
    const size=count(box);
    $("scanSelection").textContent=(selection?"Box":"Extent")+" · "+size.toLocaleString()+" traces · "+(size*scan.count).toLocaleString()+" samples"+
      (size>scan.capacity?" · Narrow to "+scan.capacity.toLocaleString()+" traces":size<2?" · Select two or more traces":"");
    $("scanOpen").disabled=!!job||size<2||size>scan.capacity;
    $("scanZoom").disabled=!selection;
    if(!drag){
      const area=areaStats(box);
      properties("scanArea",[["Valid bins",area.valid.toLocaleString()+" / "+size.toLocaleString()],
        ["Mean · "+labels[attr()],area.valid?shortNum(area.mean):"—"],
        ["Accepted delays",area.acceptedDelays.toLocaleString()]]);
    }
  }
  function areaStats(box){
    let valid=0,sum=0,acceptedDelays=0;
    for(let y=box.y0;y<=box.y1;y++)for(let x=box.x0;x<=box.x1;x++){
      const i=cell(x,y),value=scan[attr()][i];
      if(Number.isFinite(value)){valid++;sum+=value}
      if(!scan.flag[i])acceptedDelays++;
    }
    return {from:identify(cell(box.x0,box.y0)),to:identify(cell(box.x1,box.y1)),
      traces:count(box),attribute:labels[attr()],valid,mean:valid?sum/valid:null,acceptedDelays};
  }
  $("scanJSON").onclick=()=>{
    const delayQC=Object.fromEntries(scan.flags.map(name=>[name,0]));
    for(const flag of scan.flag)delayQC[scan.flags[flag]]++;
    const report={version:releaseVersion,completedUTC:scan.completedUTC,source:sourceName,
      files:files.map((f,i)=>({role:i?"monitor":"baseline",name:f.name,bytes:f.size})),
      samples:{first:scan.first,last:scan.last,origin_ms:scan.time,interval_ms:scan.dt,totalPerTrace:scan.full},
      processing:{input:"Raw monitor minus baseline, no shift or FIR",positiveDelay:"monitor later",
        lagRadius_samples:settings.radius,minPeakR:settings.cut},
      registration:{mode:$("scanShape").textContent,comparedCDPs:scan.compared,warning:$("scanWarning").textContent},
      traces:scan.n,live:scan.live,pooledNRMS_pct:scan.pooled,delayQC,area:areaStats(selection||frame)};
    download("survey-qc.json",JSON.stringify(report,null,2),"application/json");
  };
  function point(e){
    return {x:frame.x0+clamp(Math.floor((e.offsetX-55)*(frame.x1-frame.x0+1)/(map.clientWidth-78)),0,frame.x1-frame.x0),
      y:frame.y0+clamp(Math.floor((e.offsetY-12)*(frame.y1-frame.y0+1)/(map.clientHeight-52)),0,frame.y1-frame.y0)};
  }
  map.onpointerdown=e=>{if(!job&&e.button===0){drag=point(e);map.setPointerCapture(e.pointerId)}};
  map.onpointermove=e=>{
    const p=point(e),i=cell(p.x,p.y);
    $("scanHover").textContent=identify(i)+" · "+labels[attr()]+" "+shortNum(scan[attr()][i])+" · "+scan.flags[scan.flag[i]];
    if(drag){selection=boxOf(drag,p);showSelection()}
  };
  map.onpointerup=e=>{
    if(!drag)return;
    const p=point(e);selection=boxOf(drag,p);drag=null;
    if(count(selection)===1)selection=null;
    focus=p;drawMap();showBin();readSection();
  };
  map.onpointercancel=()=>{drag=null;selection=null;showSelection()};
  $("scanZoom").onclick=()=>{frame=selection;selection=null;drawMap();readSection()};
  $("scanReset").onclick=()=>{frame=extent();selection=null;drawMap();readSection()};
  $("scanPeak").onclick=jumpPeak;
  $("scanAttribute").onchange=()=>{scaleMap();drawMap();showBin()};
  $("scanOpen").onclick=()=>{
    const box=selection||frame,ids=[];
    for(let y=box.y0;y<=box.y1;y++)for(let x=box.x0;x<=box.x1;x++)ids.push(cell(x,y));
    status("Gathering selected records…");request(ids.sort((a,b)=>a-b));
  };
  function lineBounds(){
    return $("scanDirection").selectedIndex?
      {...frame,x0:focus.x,x1:focus.x}:{...frame,y0:focus.y,y1:focus.y};
  }
  $("scanSelectLine").onclick=()=>{selection=lineBounds();showSelection()};
  function readSection(){
    haltPreview();section.getContext("2d").clearRect(0,0,section.width,section.height);
    const cross=$("scanDirection").selectedIndex===1;
    const b=lineBounds(),span=count(b);
    if(span<2){$("scanFenceName").textContent="Choose a section with at least two bins.";return}
    const limit=Math.min(400,scan.capacity,Math.floor(500000/scan.count)),width=Math.min(span,limit);
    const offset=clamp((cross?focus.y-b.y0:focus.x-b.x0)-Math.floor(width/2),0,span-width);
    const ids=Array.from({length:width},(_,j)=>cell(b.x0+(cross?0:offset+j),b.y0+(cross?offset+j:0)));
    const sorted=ids.slice().sort((a,b)=>a-b);
    const key=ids.join(",");
    const label=identify(ids[0])+" → "+identify(ids.at(-1))+" · "+width+" bins";
    if(recent.has(key)){
      profile=recent.get(key);recent.delete(key);recent.set(key,profile);
      $("scanFenceName").textContent=label;drawSection();return;
    }
    $("scanFenceName").textContent="Reading section…";
    const task=preview=new Worker("survey-scan.js?v="+releaseVersion);
    task.onmessage=({data})=>{
      if(preview!==task)return;
      haltPreview();
      if(data.error){$("scanFenceName").textContent=data.error;return}
      const block=data.block;
      const order=ids.map(i=>sorted.indexOf(i));
      profile={block,order,ids};
      if(recent.size>=3)recent.delete(recent.keys().next().value);
      recent.set(key,profile);
      $("scanFenceName").textContent=label;
      drawSection();
    };
    task.onerror=()=>{$("scanFenceName").textContent="Section unavailable";haltPreview()};
    task.postMessage({files,settings,ids:sorted,preview:true});
  }
  function drawSection(){
    if(!profile)return;
    const {block,ids,order}=profile,mode=$("scanVintage").selectedIndex;
    const [c,w,hgt]=context(section),tmp=document.createElement("canvas");
    tmp.width=ids.length;tmp.height=scan.count;
    const ctx=tmp.getContext("2d"),img=ctx.createImageData(ids.length,scan.count);
    const modes=mode===3?[1,2,0]:[mode],width=(w-78)/modes.length,top=mode===3?23:4;
    const sample=(j,i,q)=>q===1?block.a[j][i]:q===2?block.b[j][i]:block.b[j][i]-block.a[j][i];
    let sum=0,live=0;
    for(let i=0;i<ids.length;i++)if(!block.audit.excluded[i]){
      for(let j=0;j<scan.count;j++)sum+=sample(j,i,mode===3?1:mode)**2;
      live++;
    }
    const gain=live&&sum?1/(3*Math.sqrt(sum/(scan.count*live))):1;
    const cursor=ids.indexOf(cell(focus.x,focus.y));
    modes.forEach((q,index)=>{
      const left=55+index*width;
      for(let x=0;x<ids.length;x++){
        const i=order[x];
        if(block.audit.excluded[i])continue;
        for(let j=0;j<scan.count;j++){
          const v=clamp(sample(j,i,q)*gain,-1,1),d=244*(1-Math.abs(v));
          img.data.set(v>0?[d+187*v,d+31*v,d+46*v,255]:[d-20*v,d-67*v,d-160*v,255],4*(j*ids.length+x));
        }
      }
      ctx.putImageData(img,0,0);c.drawImage(tmp,left,top,width,hgt-top-10);
      if(mode===3){
        c.fillText(["M − B","Baseline","Monitor"][q],left+4,15,width-6);
        if(index)line(c,[[left,top],[left,hgt-10]],"#12293c",2);
      }
      const x=left+(cursor+.5)*width/ids.length;
      line(c,[[x,top],[x,hgt-10]],"#001929",3);line(c,[[x,top],[x,hgt-10]],"#ffce47",1);
    });
    c.textAlign="right";
    for(let j=0;j<5;j++)c.fillText(fmt(scan.time+j*(scan.count-1)*scan.dt/4),50,top+7+j*(hgt-top-20)/4,48);
  }
  $("scanDirection").onchange=readSection;
  $("scanVintage").onchange=drawSection;
  section.onclick=e=>{
    if(!profile||job)return;
    const {ids}=profile,width=section.clientWidth-78;
    if(e.offsetX<55||e.offsetX>=55+width)return;
    const frac=(e.offsetX-55)/width*($("scanVintage").selectedIndex===3?3:1);
    const idx=Math.floor((frac%1)*ids.length);
    const d=idx-ids.indexOf(cell(focus.x,focus.y));
    if($("scanDirection").selectedIndex)focus.y+=d;else focus.x+=d;
    selection=null;drawMap();drawSection();showBin();
  };
  $("scanCSV").onclick=async()=>{
    const data=scan,names=Object.keys(labels),chunks=["Trace,Inline,Crossline,First_ms,Last_ms,NRMS_pct,Difference_RMS,Delay_ms,RMS_change_pct,Similarity,Peak_XCOR,Delay_QC,Lag_samples,Min_r\r\n"];
    $("scanCSV").disabled=true;
    for(let j=0;j<data.n;j+=5000){
      const lines=[];
      for(let i=j;i<Math.min(data.n,j+5000);i++)lines.push([i+1,data.grid.index?data.il[i]:"",data.grid.index?data.xl[i]:"",
        data.time,data.time+(data.count-1)*data.dt,...names.map(id=>Number.isFinite(data[id][i])?data[id][i]:""),
        data.flags[data.flag[i]],data.settings.radius,data.settings.cut].join(","));
      chunks.push(new Blob([lines.join("\r\n")+"\r\n"]));
      await new Promise(resolve=>setTimeout(resolve,0));
      if(scan!==data||!modal.open)return;
    }
    download("survey-scan.csv",new Blob(chunks),"text/csv");$("scanCSV").disabled=false;
  };
  new ResizeObserver(()=>{if(modal.open&&scan){drawMap();drawSection()}}).observe(map);
  return {open};
}
