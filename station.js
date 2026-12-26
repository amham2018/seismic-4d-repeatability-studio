// Linked comparison views. The Lab owns the scientific state and validity masks.
const station=(()=>{
  const modes=["Baseline","Monitor","Monitor − baseline","Curtain","Blend","Flicker"];
  const controls=["wsLayout","wsGain","wsDiff","wsOverlay","wsPicks"];
  const panels=[];
  let sample=0,start=0,length=0,pins=[],cache,blink=false,timer,split=50,plan;
  function stop(){clearInterval(timer);timer=null;blink=false}
  function reset(){
    stop();cache=null;start=length=sample=0;pins=[];
    $("wsLayout").value="quad";
    panels.forEach((p,i)=>{p.mode.selectedIndex=i;p.mix.value=50});
  }
  function save(){
    return {sample,start,length,pins,split,panels:panels.map(p=>[p.mode.selectedIndex,p.mix.value]),
      controls:controls.map(id=>$(id).type==="checkbox"?$(id).checked:$(id).value)};
  }
  function restore(data){
    if(!data)return;
    ({sample,start,length,pins,split}=data);
    panels.forEach((p,i)=>{p.mode.selectedIndex=data.panels[i][0];p.mix.value=data.panels[i][1]});
    controls.forEach((id,i)=>$(id)[$(id).type==="checkbox"?"checked":"value"]=data.controls[i]);
  }
  function fit(gate){
    let lo=m,hi=-1;
    if(gate)for(const i of indices){
      const g=labState.selected.ranges[i];
      if(g){lo=Math.min(lo,g[0]);hi=Math.max(hi,g[1])}
    }
    const pad=Math.ceil((hi-lo+1)*.14);
    start=hi<0?0:Math.max(0,lo-pad);
    length=hi<0?m:Math.min(m,hi+pad+1)-start;
    sample=Math.floor(start+length/2);paint();
  }
  function sectionData(state){
    const lineKey=axis+"-"+indices[0];
    if(cache&&cache.key===lineKey&&cache.coef===state.coef&&cache.shift===s&&cache.a===A)return cache;
    const size=m*indices.length,base=new Float64Array(size),mon=new Float64Array(size);
    for(let x=0;x<indices.length;x++){
      const i=indices[x],bad=surveyAudit?.excluded[i];
      for(let t=0;t<m;t++){
        const j=t*indices.length+x;
        base[j]=bad?NaN:A[t][i];
        mon[j]=bad?NaN:monitorValue(B,t,i,s,state.coef);
      }
    }
    return cache={key:lineKey,shift:s,a:A,coef:state.coef,base,mon,images:new Map()};
  }
  function bitmap(mode,mix){
    const gain=+$("wsGain").value*(mode===2?+$("wsDiff").value:1);
    const key=[mode,gain,mode===4?mix:0].join("/");
    if(cache.images.has(key))return cache.images.get(key);
    const src=document.createElement("canvas");
    src.width=indices.length;src.height=m;
    const c=src.getContext("2d"),img=c.createImageData(src.width,m);
    const colors=Array.from({length:511},(_,i)=>color(i/510,1));
    for(let j=0;j<cache.base.length;j++){
      const a=cache.base[j],b=cache.mon[j];
      const v=mode===0?a:mode===1?b:mode===2?b-a:a*(1-mix)+b*mix;
      if(!Number.isFinite(v))continue;
      const rgb=colors[clamp(Math.round(255+255*v*gain/peak),0,510)];
      img.data[4*j]=rgb[0];img.data[4*j+1]=rgb[1];img.data[4*j+2]=rgb[2];img.data[4*j+3]=255;
    }
    c.putImageData(img,0,0);
    if(cache.images.size>=6)cache.images.delete(cache.images.keys().next().value);
    cache.images.set(key,src);return src;
  }
  function paint(){
    if(!cache||!labState||!winResult||view!=="lab"||$("station").hidden)return;
    const x=indices.indexOf(k);
    panels.forEach(p=>{if(!p.el.hidden)drawPanel(p,x,sample)});
    probe(x,sample);
  }
  function probe(x,t){
    const j=t*indices.length+x,a=cache.base[j],b=cache.mon[j];
    $("wsProbe").textContent=spot(indices[x])+"   "+fmt(time(t))+" ms   B "+shortNum(a)+"   M "+shortNum(b)+"   Δ "+shortNum(b-a);
  }
  function drawPanel(p,x,t){
    const [c,w,h]=context(p.canvas),W=w-60,H=h-30,N=indices.length;
    if(W<1||H<1)return;
    const mode=p.mode.selectedIndex,mix=p.mix.value/100;
    const X=i=>46+(i+.5)*W/N,Y=j=>6+(j+.5-start)*H/length;
    p.mix.hidden=mode!==3&&mode!==4;
    p.caption.textContent=(mode===5?(blink?"Monitor":"Baseline"):mode===3?"Curtain "+p.mix.value+"%":mode===4?"M "+p.mix.value+"%":mode===2?"Δ × "+$("wsDiff").value:mode===1?(labState.post?"FIR matched":"Before FIR"):"TWT (ms)")+"  ·  "+$("lineLabel").textContent;
    const put=i=>c.drawImage(bitmap(i,mix),0,start,N,length,46,6,W,H);
    c.imageSmoothingEnabled=true;
    if(mode===3){
      put(0);c.save();c.beginPath();c.rect(46+W*mix,6,W*(1-mix),H);c.clip();c.clearRect(46,6,W,H);put(1);c.restore();
      line(c,[[46+W*mix,6],[46+W*mix,H+6]],"#08263d",2);
    }else put(mode===5?+blink:mode);
    c.save();c.beginPath();c.rect(46,6,W,H);c.clip();
    function curve(value,ink,dashed=false){
      c.beginPath();let connected=false;
      indices.forEach((id,i)=>{
        const v=value(id);
        if(!Number.isFinite(v)){connected=false;return}
        if(connected)c.lineTo(X(i),Y(v));else c.moveTo(X(i),Y(v));
        connected=true;
      });
      c.setLineDash(dashed?[6,4]:[]);c.strokeStyle="#02172daa";c.lineWidth=3;c.stroke();
      c.strokeStyle=ink;c.lineWidth=1.4;c.stroke();c.setLineDash([]);
    }
    if($("wsOverlay").checked)for(const edge of [0,1])curve(id=>labState.selected.ranges[id]?.[edge],"#12eed6",true);
    if(labState.slice)curve(labState.sliceAt,"#f5a000");
    if($("wsPicks").checked)for(const layer of horizons)if(layer.visible)curve(id=>layer.points.get(id),layer.color);
    for(const [stroke,width] of [["#082136bb",2.5],["#ffdf72",1]]){
      line(c,[[X(x),6],[X(x),H+6]],stroke,width);
      line(c,[[46,Y(t)],[46+W,Y(t)]],stroke,width);
    }
    c.restore();c.textAlign="right";
    for(let j=0;j<=4;j++){
      const q=start+Math.round(j*(length-1)/4);
      c.fillText(fmt(time(q)),42,Y(q)+3,40);
    }
    c.textAlign="center";
    const steps=Math.max(1,Math.min(N-1,Math.floor(W/74)));
    for(let j=0;j<=steps;j++){
      const i=Math.round(j*(N-1)/steps);
      c.fillText(grid.pairs[indices[i]][axis?0:1],X(i),h-6,44);
    }
  }
  function panel(i){
    const el=document.createElement("div");
    el.className="viewport";
    el.innerHTML='<div class="vhead"><select aria-label="Section '+(i+1)+' display"></select><input type="range" min="0" max="100" aria-label="Comparison percentage"><span></span><button title="Toggle single view">⛶</button></div><div class="wsPlot"><canvas aria-label="Linked section '+(i+1)+'"></canvas></div>';
    const mode=el.querySelector("select"),mix=el.querySelector("input"),canvas=el.querySelector("canvas");
    const p={el,mode,mix,canvas,caption:el.querySelector("span")};
    panels.push(p);$("station").append(el);
    modes.forEach(label=>mode.add(new Option(label)));mode.selectedIndex=i;
    mode.onchange=draw;mix.oninput=paint;
    el.querySelector("button").onclick=()=>{
      if(i){const q=panels[0];[q.mode.selectedIndex,mode.selectedIndex]=[mode.selectedIndex,q.mode.selectedIndex];[q.mix.value,mix.value]=[mix.value,q.mix.value]}
      $("wsLayout").value=$("wsLayout").value==="one"?"quad":"one";draw();
    };
    el.ondragover=e=>{e.preventDefault();el.classList.add("wsTarget")};
    el.ondragleave=()=>el.classList.remove("wsTarget");
    el.ondrop=e=>{
      e.preventDefault();el.classList.remove("wsTarget");
      const id=e.dataTransfer.getData("application/x-strata");
      if(/^[012]$/.test(id)){mode.selectedIndex=+id;draw()}
    };
    const pos=e=>[clamp(Math.floor((e.offsetX-46)*indices.length/(canvas.clientWidth-60)),0,indices.length-1),
      start+clamp(Math.floor((e.offsetY-6)*length/(canvas.clientHeight-30)),0,length-1)];
    let drag,frame;
    canvas.onpointerdown=e=>{
      if(e.button!==0)return;
      drag={y:e.clientY,start,moved:false};canvas.setPointerCapture(e.pointerId);
    };
    canvas.onpointermove=e=>{
      const [x,t]=pos(e);
      if(drag&&Math.abs(e.clientY-drag.y)>3)drag.moved=true;
      if(drag?.moved)start=clamp(drag.start-Math.round((e.clientY-drag.y)*length/(canvas.clientHeight-30)),0,m-length);
      cancelAnimationFrame(frame);
      frame=requestAnimationFrame(()=>{
        if(view!=="lab"||!cache)return;
        panels.forEach(q=>{if(!q.el.hidden)drawPanel(q,x,t)});probe(x,t);
      });
    };
    canvas.onpointerleave=()=>{cancelAnimationFrame(frame);paint()};
    canvas.onpointercancel=()=>{drag=null;paint()};
    canvas.onpointerup=e=>{
      if(!drag)return;
      const [x,t]=pos(e),moved=drag.moved;drag=null;cancelAnimationFrame(frame);
      if(!moved){sample=t;if(labState.fixedTime)$("timeDepth").value=time(t);selectTrace(indices[x])}else paint();
    };
    canvas.onwheel=e=>{
      e.preventDefault();
      const [,t]=pos(e),next=clamp(Math.round(length*(e.deltaY<0?.8:1.25)),Math.min(8,m),m);
      start=clamp(Math.round(t-(t-start)*next/length),0,m-next);length=next;sample=t;paint();
    };
    canvas.ondblclick=()=>fit(false);
  }
  function objects(){
    const list=$("wsObjects");list.replaceChildren();
    const add=(name,fn,on=false)=>{
      const button=document.createElement("button");button.textContent=name;button.title=name;
      button.onclick=fn;button.setAttribute("aria-pressed",on);list.append(button);
    };
    winResult.config.windows.forEach((w,i)=>add(gateName(w,i),()=>{$("labWindow").selectedIndex=i;show("lab")},i===labState.i));
    horizons.forEach(layer=>add((layer.visible?"☑ ":"☐ ")+layer.name,()=>{layer.visible=!layer.visible;syncMarks();show("lab")}));
    pins.forEach((pin,i)=>add("◆ "+spot(pin.k)+" · "+fmt(time(pin.sample))+" ms",()=>{
      if(!winResult){show("lab");if(!winResult)return}
      axis=$("direction").selectedIndex=pin.axis;start=pin.start;length=pin.length;sample=pin.sample;
      $("labWindow").selectedIndex=Math.min(pin.window,winResult.results.length-1);
      $("timeDepth").value=time(sample);if(pin.slice!=null)$("sliceDepth").value=pin.slice;$("attribute").value=pin.attr;selectTrace(pin.k);show("lab");
    }));
    if(pins.length)add("Remove last bookmark",()=>{pins.pop();objects()});
  }
  function render(state){
    stop();
    const layout=$("wsLayout").value,quad=layout==="quad",qc=layout==="qc";
    const root=$("station");
    root.hidden=qc;$("stationFoot").hidden=qc;
    root.dataset.layout=layout;
    if(quad&&plan.parentNode!==root)root.append(plan);
    if(!quad&&plan.parentNode===root)document.querySelector(".labGrid").prepend(plan);
    plan.hidden=!(quad||qc);
    $("wsDivider").hidden=layout==="one";
    root.style.setProperty("--split",split+"%");
    panels.forEach((p,i)=>p.el.hidden=i>=(quad?3:layout==="pair"?2:1));
    const keys=axis?grid.xl:grid.il,idx=keys.indexOf(grid.pairs[k][axis]);
    $("wsLine").replaceChildren(...keys.map((v,i)=>new Option(grid.volume?(axis?"XL ":"IL ")+v:"Section",i)));
    $("wsLine").selectedIndex=idx;
    $("wsAxis").selectedIndex=axis;
    $("wsAxis").disabled=$("wsLine").disabled=!grid.volume;
    $("wsPrev").disabled=idx===0;$("wsNext").disabled=idx===keys.length-1;
    for(const id of ["wsFit","wsGate","wsGain","wsDiff","wsOverlay","wsPicks","wsImage","wsPin"])$(id).disabled=qc;
    objects();
    if(qc)return;
    if(!length){length=m;sample=Math.floor(m/2)}
    if(state.fixedTime){
      sample=state.timeIndex;
      if(sample<start||sample>=start+length)start=clamp(sample-Math.floor(length/2),0,m-length);
    }
    sectionData(state);paint();
    if(panels.some(p=>!p.el.hidden&&p.mode.selectedIndex===5))
      timer=setInterval(()=>{if(!document.hidden){blink=!blink;paint()}},650);
  }
  function review(){
    const {values,attr,post,i}=labState;
    const scoped=values.map((v,j)=>inBox(j)?v:null);
    const finite=scoped.filter(Number.isFinite).map(Math.abs).sort((a,b)=>a-b);
    $("wsLevel").value=quantile(finite,.9)??0;
    $("wsScope").textContent=unitLabels[attr]+" · W"+(i+1)+" · "+(post?"Matched":"Before FIR")+" · "+(box?"Map ROI":"All traces")+" · "+finite.length+" valid bins";
    function update(){
      const threshold=$("wsLevel").valueAsNumber,min=$("wsBins").valueAsNumber;
      const list=$("wsList");list.replaceChildren();$("wsCSV").disabled=true;
      let bodies;
      try{bodies=connectedBodies(grid.lines,scoped,threshold,min,$("wsSign").value)}
      catch(e){$("wsCount").textContent=e.message;return}
      $("wsCount").textContent=bodies.length+" regions · "+bodies.reduce((v,b)=>v+b.ids.length,0)+" bins · Largest 200 listed";
      const table=document.createElement("table");list.append(table);
      table.innerHTML="<tr><th>Region</th><th>Bins</th><th>Mean</th><th>Peak</th><th>Peak location</th><th></th></tr>";
      bodies.slice(0,200).forEach((b,j)=>{
        const row=table.insertRow();
        for(const val of [j+1,b.ids.length,shortNum(b.mean),shortNum(values[b.peak]),spot(b.peak)])row.insertCell().textContent=val;
        const btn=document.createElement("button");btn.textContent="Inspect";
        btn.onclick=()=>{$("wsGroups").close();selectTrace(b.peak);fit(true)};
        row.insertCell().append(btn);
      });
      $("wsCSV").disabled=!bodies.length;
      $("wsCSV").onclick=()=>{
        const rows=["Region,Bins,Mean,Peak,Trace,Source_baseline,Source_monitor,IL,XL,Attribute,Value,Window,Stage,Shift_ms,Min_abs,Min_bins,Slice_ms,Reference_window,Min_r,Lag_samples"];
        const first=surveyAudit?.selection?.[0]?.first??1;
        bodies.forEach((b,j)=>b.ids.forEach(id=>{
          const source=surveyAudit?.sourceTraces?.[id];
          rows.push([j+1,b.ids.length,b.mean,values[b.peak],id+1,source??first+id,source??(first+(surveyAudit?.order?.[id]??id+1)-1),
            ...(keys[id]?keys[id].split("/"):["",""]),attr,values[id],i+1,post?"Matched":"Before FIR",s*dt,threshold,min,labState.slice?time(labState.sliceAt(id)):null,labState.reference?labState.refIndex+1:null,labState.cut,labState.radius].join(","));
        }));
        download("anomalies.csv",rows.join("\r\n"),"text/csv");
      };
    }
    for(const id of ["wsLevel","wsBins","wsSign"])$(id).oninput=update;
    update();$("wsGroups").showModal();
  }
  function image(){
    paint();
    const out=document.createElement("canvas"),root=$("station"),rect=root.getBoundingClientRect();
    out.width=2*rect.width;out.height=2*(rect.height+60);
    const c=out.getContext("2d");c.scale(2,2);c.fillStyle="#102539";c.fillRect(0,0,out.width,out.height);
    c.fillStyle="white";c.font="14px Arial";
    c.fillText(projectName+"   /   "+spot(k)+"   /   W"+(labState.i+1)+"   /   "+(labState.post?"Matched":"Before FIR")+"   /   Shift "+fmt(s*dt)+" ms",10,20,rect.width-20);
    root.querySelectorAll(".viewport").forEach(el=>{
      if(el.hidden)return;
      const plot=el.querySelector("canvas"),b=plot.getBoundingClientRect(),x=b.x-rect.x,y=b.y-rect.y+30;
      const p=panels.find(p=>p.el===el);
      c.fillText(p?p.mode.value+"   "+p.caption.textContent:$("mapName").textContent+"   "+shortNum(labState.lo)+" to "+shortNum(labState.hi),x+8,y-8,b.width-16);
      c.drawImage(plot,x,y,b.width,b.height);
      if(!p){
        const g=c.createLinearGradient(x,0,x+b.width,0);
        ramps[+labState.signed].forEach((v,i)=>g.addColorStop(i/4,v));
        c.fillStyle=g;c.fillRect(x,y+b.height,b.width,7);c.fillStyle="white";
      }
    });
    c.fillText("Strata "+releaseVersion+"   /   TWT (ms)   /   Gain × "+$("wsGain").value+"   /   Red positive · Blue negative   /   "+$("labWindow").selectedOptions[0].text,10,rect.height+49,rect.width-20);
    out.toBlob(blob=>download("comparison.png",blob,"image/png"));
  }
  function init(){
    plan=document.querySelector(".labGrid .plan");
    for(let i=0;i<3;i++)panel(i);
    const divider=document.createElement("div");divider.id="wsDivider";$("station").append(divider);
    divider.onpointerdown=e=>divider.setPointerCapture(e.pointerId);
    divider.onpointermove=e=>{
      if(!divider.hasPointerCapture(e.pointerId))return;
      const b=$("station").getBoundingClientRect();
      split=clamp((e.clientX-b.x)*100/b.width,30,70);
      $("station").style.setProperty("--split",split+"%");paint();
    };
    divider.onlostpointercapture=draw;
    const group=document.createElement("details");group.className="wsObjects";group.open=true;
    group.innerHTML="<summary>Intervals &amp; horizons</summary><div id='wsObjects'></div>";
    $("tree").append(group);
    document.querySelectorAll("#tree details:first-child button").forEach((button,i)=>{
      button.draggable=true;button.title="Drag onto a comparison section";
      button.ondragstart=e=>e.dataTransfer.setData("application/x-strata",i);
    });
    document.addEventListener("keydown",e=>{
      if(view!=="lab"||!labState||!winResult||e.altKey||e.ctrlKey||e.metaKey||document.querySelector("dialog[open]")||e.target.closest("input,select,textarea,[contenteditable]"))return;
      if(["PageDown","PageUp"].includes(e.key)&&grid.volume){
        e.preventDefault();stepLine(e.key==="PageDown"?1:-1);
      }
      if(["ArrowLeft","ArrowRight"].includes(e.key)){
        e.preventDefault();selectTrace(indices[clamp(indices.indexOf(k)+(e.key==="ArrowRight"?1:-1),0,indices.length-1)]);
      }
    });
    $("wsAxis").onchange=()=>{axis=$("direction").selectedIndex=$("wsAxis").selectedIndex;draw()};
    $("wsLine").onchange=()=>selectLine(+$("wsLine").value);
    $("wsPrev").onclick=()=>stepLine(-1);$("wsNext").onclick=()=>stepLine(1);
    $("wsLayout").onchange=draw;
    controls.slice(1).forEach(id=>$(id).onchange=paint);
    $("wsFit").onclick=()=>fit(false);$("wsGate").onclick=()=>fit(true);
    $("wsReview").onclick=review;$("wsImage").onclick=image;
    $("wsPin").onclick=()=>{
      pins.push({k,axis,sample,start,length,window:labState.i,attr:labState.attr,slice:$("sliceDepth").value});objects();
      $("wsProbe").textContent="Bookmark "+pins.length+" saved in workspace · Save project to retain";
    };
    new ResizeObserver(()=>{if(view==="lab"&&labState)paint()}).observe($("station"));
  }
  return {init,render,reset,stop,save,restore};
})();
