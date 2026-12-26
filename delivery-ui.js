function setupDelivery(){
  for(let i=0;i<=100;i+=5)$("sliceDepth").add(new Option(i,i));
  let generation=0;
  async function previewInput(){
    const id=++generation,files=[$("base").files[0],$("mon").files[0]];
    const seg=files.some(f=>f&&/\.se?gy$/i.test(f.name));
    $("segBlock").hidden=!seg;$("sampling").hidden=seg;
    $("error").textContent="";$("acceptXY").checked=false;
    if(!seg)return;
    const info=await Promise.all(files.map(async(file,i)=>{
      if(!file)return "";
      try{
        const head=new DataView(await file.slice(0,3600).arrayBuffer());
        const samples=head.getUint16(3220),width=({1:4,2:4,3:2,5:4,8:1})[head.getUint16(3224)];
        const ext=head.getUint16(3500)?head.getInt16(3504):0;
        const traces=(file.size-3600-3200*ext)/(240+samples*width);
        if(!Number.isInteger(traces)||traces<2)return "Check SEG-Y layout";
        return (i?"Monitor":"Baseline")+" · "+traces.toLocaleString()+" traces × "+samples+" · "+head.getUint16(3216)/1000+" ms";
      }catch{return "Unreadable SEG-Y header"}
    }));
    if(id===generation)$("fileLayout").textContent=info.filter(Boolean).join("   /   ")+" · Selected trace block ≤128 MB per file.";
  }
  $("base").onchange=$("mon").onchange=previewInput;
  for(const id of ["block-first","block-last","block-start","block-end","reorder"])
    $(id).oninput=()=>{$("acceptXY").checked=false};
}
function auditRecord(){
  if(!surveyAudit)return null;
  const {headers,...info}=surveyAudit;
  return info;
}
function inputStatus(){
  const a=surveyAudit;
  if(!a)return activeModel?"Synthetic pair":"Legacy project · verify inputs";
  if(a.mismatch||a.unitsMismatch)return "Review CDP coordinates";
  if(!a.compared)return a.mode.startsWith("Paired")?"Verify trace order":"Verify coordinates";
  return a.compared===n?"CDP headers agree":"Partial CDP coverage";
}
function updateRunBar(state){
  const count=surveyAudit?.excluded.filter(Boolean).length||0;
  $("reviewInput").textContent=inputStatus();
  $("reviewInput").classList.toggle("attention",!!surveyAudit&&surveyAudit.compared!==n||!!surveyAudit?.mismatch);
  $("runSummary").textContent=(grid.volume?grid.il.length+" IL × "+grid.xl.length+" XL":n+" traces")+" · "+dt+" ms"+
    (count?" · "+count+" excluded":"")+(state.fixedTime?" · "+fmt(time(state.timeIndex))+" ms":state.slice?" · "+Math.round(state.fraction*100)+"% through W"+(state.i+1):"");
}
function productDescription(state){
  const [start,end]=productSupport(m,s,state.coef);
  return {baselineOrder:true,shiftSamples:s,stage:state.post?"Matched":"Before FIR",
    firstMs:time(start),lastMs:time(end),samples:end-start+1,intervalMs:dt,
    difference:"monitor minus baseline",excluded:"zero, SEG-Y trace ID 2",scope:"all bins, full common support"};
}
function deliveryScans(){
  return winResult.results.map((result,i)=>i===labState.i?labState.rows:
    scanSurvey(A,B,result,s,dt,labState.radius,labState.post));
}
function openDelivery(){
  if(view!=="lab")show("lab");
  if(!winResult||!labState){openSetup("windowDialog");return}
  const state=labState,info=surveyAudit,product=productDescription(state);
  const excluded=info?.excluded.filter(Boolean).length||0;
  const warnings=[];
  if(!info)warnings.push(activeModel?"Synthetic survey. Validate the workflow on field data before interpretation.":"Legacy project. Header audit unavailable.");
  if(info){
    if(info.mode.startsWith("Paired"))warnings.push("Trace pairing is positional. Check acquisition order.");
    if(info.compared<n)warnings.push((n-info.compared)+" bins lack comparable CDP coordinates.");
    if(info.mismatch||info.unitsMismatch)warnings.push(info.mismatch+" CDP differences · "+info.unitsMismatch+" unit conflicts · maximum offset "+shortNum(info.maxOffset)+" header units. Registration override used.");
    if(!grid.volume&&keys.some(Boolean))warnings.push("No complete 3D rectangle. Maps use trace order.");
    if(excluded)warnings.push(excluded+" dead, dummy or zero-energy pairs excluded from 4D statistics.");
    warnings.push("Confirm survey datum, CRS, polarity, phase and processing history independently.");
  }
  const block=info?.selection[0];
  $("pairReview").textContent=projectName+"\n"+(info?.mode||inputStatus())+" · "+n+" traces × "+m+" samples · "+fmt(t0)+"–"+fmt(time(m-1))+" ms · "+dt+" ms sampling"+
    (info?.sourceTraces?"\nSurvey scan selection · "+n+" of "+block.fileTraces+" source traces · samples "+block.start+"–"+block.end:block?"\nSource traces "+block.first+"–"+block.last+" of "+block.fileTraces+" · samples "+block.start+"–"+block.end+" of "+block.fileSamples:"");
  $("deliveryWarnings").textContent=warnings.join(" ");
  $("deliveryStage").textContent=product.stage+" · min r "+state.cut+" · ±"+fmt(state.radius*dt)+" ms";
  const table=document.createElement("table");
  function row(values,heading=false){
    const tr=table.insertRow();
    for(const text of values){
      const td=document.createElement(heading?"th":"td");td.textContent=text;tr.append(td);
    }
    return tr;
  }
  row(["Interval","Support","Coverage","NRMS raw","NRMS FIR","Δt valid","Δt P10 / P50 / P90 (ms)","Median ΔRMS"],true);
  const validation=auditRows();
  deliveryScans().forEach((rows,i)=>{
    const a=validation[i],delays=rows.filter(r=>screening(r,state.cut)==="ok").map(r=>r.delay).sort((a,b)=>a-b);
    const rms=rows.map(r=>r?.amp).filter(Number.isFinite).sort((a,b)=>a-b);
    const percent=v=>Number.isFinite(v)?shortNum(v)+"%":"—";
    row([gateName(winResult.config.windows[i],i),a.role.label,a.complete+" / "+n,percent(a.before[0]),percent(a.matched?.[0]),
      delays.length+" / "+a.complete,[.1,.5,.9].map(q=>shortNum(quantile(delays,q))).join(" / "),percent(quantile(rms,.5))]);
  });
  $("performance").replaceChildren(table);
  const blind=validation.filter(a=>a.role.label==="Disjoint support"&&a.comparisonTraces);
  $("matchReview").textContent=(state.coef?(!blind.length?"No disjoint validation window. Review filter support.":blind.map(a=>"W"+a.window+" · "+a.improved+" / "+a.comparisonTraces+" traces improved · median NRMS change "+shortNum(a.medianChangePP)+" pp").join("   /   ")):"Before FIR. Compare matched results on a separate stable interval.")+" All intervals use full-survey statistics. Delays are residual after shift.";
  $("productSupport").textContent=product.stage+" · "+product.samples+" samples · "+fmt(product.firstMs)+"–"+fmt(product.lastMs)+" ms · bulk shift "+fmt(s*dt)+" ms · "+excluded+" excluded traces";
  $("deliveryError").textContent="";$("delivery").showModal();
}
function exportProduct(bundle=false){
  const kind=$("productKind").value;
  const options={kind,a:A,b:B,dt,t0,keys,shift:s,coefficients:labState.coef,
    headers:surveyAudit?.headers,excluded:surveyAudit?.excluded};
  const name=kind+(labState.post?"-matched":"-before-FIR");
  $("deliveryError").textContent="";
  try{
    const binary=$("productFormat").value==="segy",file=name+(binary?".sgy":".csv");
    let payload;
    if(binary)payload=writeSegy(options);
    else{
      const product=seismicProduct(options);
      const lines=Array.from({length:product.count},(_,j)=>Array.from({length:n},(_,i)=>product.value(j,i)).join(","));
      payload=lines.join("\n");
    }
    if(!bundle)return download(file,payload,binary?"application/octet-stream":"text/csv");
    const record=runRecord();
    record.seismicOutput.file=file;
    record.seismicOutput.product=kind;
    record.seismicOutput.format=binary?"SEG-Y rev 1 big-endian IEEE Float32":"CSV samples by traces, no header";
    const files={[file]:payload,"active-attributes.csv":activeTable(),"all-intervals.csv":intervalTable(),
      "run.json":JSON.stringify(record,null,2),"horizons.json":JSON.stringify({firstMs:t0,intervalMs:dt,
      convention:"Zero-based baseline trace and sample indices",keys,...saveHorizons()})};
    download("4D-W"+(labState.i+1)+"-"+name+".zip",deliveryArchive(files),"application/zip");
  }catch(err){$("deliveryError").textContent=err.message}
}
function intervalTable(){
  const out=["Window,Trace,IL,XL,Baseline_source_trace,Monitor_source_trace,First_ms,Last_ms,Stage,Bulk_shift_ms,Input_QC,NRMS_pct,Similarity,Delay_ms,Delay_QC,Peak_r,RMS_change_pct,Difference_RMS,RMS_ratio_dB,LS_gain_M_to_B,CDP_X,CDP_Y,Coordinate_units_code"];
  const a=surveyAudit,first=a?.selection[0]?.first??1;
  deliveryScans().forEach((rows,i)=>rows.forEach((r,j)=>{
    const g=winResult.results[i].ranges[j],flag=screening(r,labState.cut);
    out.push([i+1,j+1,...(keys[j]?keys[j].split("/"):["",""]),a?.sourceTraces?.[j]??first+j,a?.sourceTraces?.[j]??(first+(a?.order?.[j]??j+1)-1),
      ...(g?g.map(time):["",""]),labState.post?"Matched":"Before FIR",s*dt,a?.reasons[j],r?.nrms,r?.corr,
      flag==="ok"?r.delay:null,flag,r?.peak,r?.amp,r?.residual,r?.db,r?.gain,...(a?.coordinates?.[j]||["","",""])]
      .map(v=>typeof v==="number"&&!Number.isFinite(v)?"":v).join(","));
  }));
  return out.join("\r\n");
}
function saveAllGates(){
  download("all-intervals.csv",intervalTable(),"text/csv");
}
