// Reproducible, sample-major synthetic survey pairs. Time in ms, interval 2 ms.
const modelFields={
  north:[
    ["loss","Peak amplitude loss (%)",55,0,100],
    ["delay","Extra delay (ms)",3.6,-10,10],
    ["lag","Regional delay (ms)",2,-8,8],
    ["variation","Delay variation (%)",100,0,200],
    ["fault","Fault offset (ms)",18,0,40],
    ["width","Wavelet width (samples)",3.7,2,7],
    ["cx","Target center X (%)",42,10,90],
    ["cy","Target center Y (%)",55,10,90],
    ["extent","Target size (%)",100,30,180]
  ],
  gas:[
    ["thickness","Sand thickness (m)",84,35,95],
    ["vp","Baseline Vp (m/s)",3000,2700,3400],
    ["rho","Baseline density (g/cm³)",2.25,2,2.5],
    ["drop","Vp loss (%)",16,-15,20],
    ["densityDrop","Density loss (%)",5,-12,12],
    ["thinning","Layer thinning (%)",0,0,12],
    ["hz","Ricker frequency (Hz)",32,20,55],
    ["fault","Fault offset (ms)",14,0,22],
    ["cx","Plume center X (%)",50,25,65],
    ["cy","Plume center Y (%)",50,25,75],
    ["extent","Plume size (%)",100,40,145]
  ]
};
for(const fields of Object.values(modelFields))fields.push(
  ["noise","Noise level (%)",100,0,300],["seed","Noise seed",31,1,2147483646]
);
function preset(kind){
  return {kind,...Object.fromEntries(modelFields[kind].map(([key,,v])=>[key,v]))};
}
function checkedModel(input){
  if(!["north","gas"].includes(input?.kind))throw Error("Choose a Strata synthetic model.");
  const p={kind:input.kind};
  if(input.demoId&&catalog.some(row=>row.id===input.demoId&&row.params.kind===p.kind))p.demoId=input.demoId;
  if(p.kind==="gas"&&input.pattern){
    if(!Object.hasOwn(catalogAPI.footprints,input.pattern))throw Error("Unknown footprint.");
    p.pattern=input.pattern;
  }
  for(const [key,label,,min,max] of modelFields[p.kind]){
    const v=key==="thinning"&&input[key]===undefined?0:input[key];
    if(!Number.isFinite(v)||v<min||v>max||(key==="seed"&&!Number.isInteger(v)))
      throw Error(label+" must be "+min+" to "+max+(key==="seed"?" (integer).":"."));
    p[key]=v;
  }
  if(p.demoId&&Object.entries(demoEntry(p).params).some(([key,value])=>p[key]!==value))
    delete p.demoId;
  return p;
}
function shape(p){
  return p.kind==="gas"?{nx:96,ny:56,nt:352,first:1400,il:3100,xl:4100}:
    {nx:80,ny:48,nt:360,first:1200,il:1200,xl:2500};
}
function targetWeight(p,x,y){
  const dx=(x-p.cx/100)*100/p.extent,dy=(y-p.cy/100)*100/p.extent;
  if(p.kind==="north")return Math.exp(-(dx*dx/.032+dy*dy/.053));
  if(p.pattern)return catalogAPI.footprintWeight(p.pattern,dx,dy);
  // Connected lobes in a sinuous sand body, confined by a sealing fault.
  const v=dy+.13*Math.sin(10*dx)-.12*dx;
  const lobes=Math.exp(-((dx/.235)**2+(v/.122)**2))+
    .72*Math.exp(-(((dx+.20)/.12)**2+((dy+.085)/.16)**2))+
    .67*Math.exp(-(((dx-.15)/.14)**2+((dy-.095)/.155)**2));
  const barrier=1/(1+Math.exp(160*(x-.745-.045*Math.sin(8*y))));
  return Math.min(1,lobes*1.18)*barrier;
}
function gasPhysics(p,w){
  const vp=p.vp*(1-w*p.drop/100),rho=p.rho*(1-w*p.densityDrop/100);
  const z=vp*rho,shale=7200;
  return {twt:2000*p.thickness*(1-w*(p.thinning||0)/100)/vp,top:(z-shale)/(z+shale)};
}
function synthPair(input){
  const p=checkedModel(input);
  const {nx,ny,nt,il,xl,first}=shape(p);
  const a=Array.from({length:nt},()=>new Float32Array(nx*ny));
  const b=a.map(()=>new Float32Array(nx*ny)),keys=[];
  let seed=p.seed;
  const noise=()=>((seed=seed*16807%2147483647)/2147483647-.5)*(p.noise/100);
  const base=p.kind==="gas"?gasPhysics(p,0):null;
  function reflect(data,i,ms,amplitude){
    const center=(ms-first)/2,radius=800/p.hz;
    for(let j=Math.max(0,Math.ceil(center-radius));j<=Math.min(nt-1,center+radius);j++){
      const u=(Math.PI*p.hz*(j-center)*.002)**2;
      data[j][i]+=amplitude*(1-2*u)*Math.exp(-u);
    }
  }
  for(let i=0;i<nx*ny;i++){
    const x=(i%nx)/nx,y=Math.floor(i/nx)/ny;
    keys.push((il+Math.floor(i/nx))+"/"+(xl+i%nx));
    const weight=targetWeight(p,x,y);
    if(p.kind==="north"){
      const fault=x>.56+.11*Math.sin(5*y)?p.fault/2:0;
      const lag=p.lag/2+(.24*Math.sin(9*x+2*y)+.12*Math.cos(12*y))*(p.variation/100);
      for(let j=0;j<nt;j++){
        a[j][i]=noise()*.046;b[j][i]=noise()*.055;
      }
      for(let z=-3;z<36;z++){
        const center=11*z+3*Math.sin(8*z)+12*Math.sin(6*x+2*y+.08*z)+5*Math.cos(10*y+3*x)+fault;
        const amp=.52*Math.sin(43*z+.3)+.36*Math.cos(z*2.8);
        const target=Math.exp(-(((z-18)/3)**2))*weight;
        const left=Math.max(14,Math.ceil(3.35*p.width+Math.max(0,-lag-target*p.delay/2)));
        const right=Math.max(17,Math.ceil(3.35*p.width+Math.max(0,lag+target*p.delay/2)));
        for(let j=Math.max(0,Math.floor(center)-left);j<=Math.min(nt-1,center+right);j++){
          const u=((j-center)/p.width)**2,v=((j-center-lag-target*p.delay/2)/p.width)**2;
          a[j][i]+=amp*(1-2*u)*Math.exp(-u);
          b[j][i]+=amp*(1-p.loss/100*target)*(1-2*v)*Math.exp(-v);
        }
      }
      continue;
    }
    const monitor=gasPhysics(p,weight),delay=monitor.twt-base.twt;
    const fault=x>.745+.045*Math.sin(8*y)?p.fault:0;
    const structure=15*Math.sin(5*x+2*y)+7*Math.cos(8*y-3*x)+fault;
    const top=1710+structure;
    for(let j=0;j<nt;j++){
      a[j][i]=noise()*.004;b[j][i]=noise()*.004;
    }
    // Stock overburden and deeper reflectors. Only deeper arrivals see the pushdown.
    for(let z=0;z<19;z++){
      const below=z>=10;
      const t=(below?1865+(z-10)*27:1414+z*26)+structure*.65+5*Math.sin(7*x+z*1.7+y*4);
      const amp=.032*Math.sin(3.8*z+.4)+.021*Math.cos(7*z+2*y-x);
      reflect(a,i,t,amp);reflect(b,i,t+(below?delay:0),amp);
    }
    for(const [data,state] of [[a,base],[b,monitor]]){
      reflect(data,i,top,state.top);
      reflect(data,i,top+state.twt,-state.top);
    }
  }
  return {a,b,keys,first};
}
if(typeof module!=="undefined"){
  const {makeCatalog}=require("./catalog");
  module.exports={preset,synthPair,gasPhysics,targetWeight,checkedModel,makeCatalog};
}
const catalogAPI=typeof module!=="undefined"?require("./catalog"):{footprints,footprintWeight,makeCatalog};
const catalog=catalogAPI.makeCatalog(preset);
function demoEntry(p){return catalog.find(row=>row.id===p.demoId)}
function modelName(p){
  const item=demoEntry(p);
  return item?item.group+" · "+item.name:p.pattern?footprints[p.pattern][0]:p.kind==="gas"?"Gas plume reservoir":"North Sea model";
}

const gasGates=[[1440,1630],[1660,1848],[1880,2064]];
function configureGas(){
  restoreWindows({...windowSettings(),windows:gasGates.map(([start,end])=>({relative:false,start,end}))});
  $("attribute").value="residual";
  $("lagRadius").value="12";
  $("target").value="1";
}
function gasView(index){
  $("labWindow").value=String(index);
  $("attribute").value=index===2?"relative":"residual";
  if(index===2)$("refWindow").value="0";
  draw();
}
function updateTour(state){
  const bar=$("gasTour"),windows=winResult.config.windows;
  bar.hidden=activeModel?.kind!=="gas"||windows.length!==3||windows.some((w,i)=>
    w.relative||w.start!==gasGates[i][0]||w.end!==gasGates[i][1]);
  if(bar.hidden)return;
  bar.querySelectorAll("button").forEach((b,i)=>b.setAttribute("aria-pressed",i===state.i&&
    (i===2?state.attr==="relative"&&state.refIndex===0:state.attr==="residual")));
  const max=gasPhysics(activeModel,1).twt-gasPhysics(activeModel,0).twt;
  $("tourName").textContent=activeModel.pattern?footprints[activeModel.pattern][0]:"Gas plume";
  $("gasNote").textContent="Full-strength Δt "+max.toFixed(2)+" ms · W3 compares against W1";
}
function runDemo(input){
  const p=checkedModel(input);
  if(typeof A!=="undefined"&&(!activeModel||marks.size||$("notes").value||winResult?.results[0]?.operator)
    &&!confirm("Replace the current surveys and unsaved work? Save a copy in Projects first."))return false;
  const gas=p.kind==="gas";
  const result=synthPair(p);
  keys=result.keys;
  sourceInfo=gas?"Synthetic · "+modelName(p)+" · "+p.thickness+" m sand · "+p.hz+" Hz":
    "Synthetic · regular IL/XL grid · nominal monitor delay "+p.lag+" ms";
  $("lagRadius").value="4";
  $("minPeak").value="0.7";
  $("fenceMode").value="difference";
  $("fenceGain").value=1;
  $("clipMap").value="robust";
  $("palette").selectedIndex=0;
  loadPair(result.a,result.b,2,result.first,modelName(p),p);
  document.querySelector("main").scrollTop=0;
  return true;
}
function readModel(){
  const kind=$("scenario").value;
  const pattern=kind==="gas"?$("footprintType").value:"";
  return checkedModel({kind,pattern,demoId:$("scenario").dataset.recipe,...Object.fromEntries(modelFields[kind].map(([key])=>[key,$("model-"+key).valueAsNumber]))});
}
function fillModel(p){
  $("scenario").value=p.kind;
  $("scenario").dataset.recipe=p.demoId||"";
  $("footprintLabel").hidden=p.kind!=="gas";
  $("footprintType").replaceChildren(new Option("Original plume",""),...Object.entries(footprints).map(([id,[name]])=>new Option(name,id)));
  $("footprintType").value=p.pattern||"";
  $("footprintType").onchange=()=>{$("scenario").dataset.recipe="";previewModel()};
  const fields=modelFields[p.kind].map(([key,text,,min,max])=>{
    const label=document.createElement("label"),el=document.createElement("input");
    el.type="number";el.min=min;el.max=max;el.step=key==="seed"?1:"any";
    el.value=p[key];el.id="model-"+key;el.title=min+" – "+max;
    label.append(text,el);
    return label;
  });
  $("modelInputs").replaceChildren(...fields);
  previewModel();
}
function previewModel(){
  let p;
  try{p=readModel()}catch(e){$("modelError").textContent=e.message;return}
  $("modelError").textContent="";
  const {nx,ny,nt,first}=shape(p);
  $("modelGrid").textContent=nx+" × "+ny+" · "+nt+" samples";
  const el=$("footprint"),c=el.getContext("2d");
  const temp=document.createElement("canvas");temp.width=nx;temp.height=ny;
  const ctx=temp.getContext("2d"),img=ctx.createImageData(nx,ny);
  for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
    const w=targetWeight(p,i/nx,j/ny);
    img.data.set([19+201*w,40+192*w,60+176*w,255],4*(j*nx+i));
  }
  ctx.putImageData(img,0,0);c.drawImage(temp,0,0,480,240);
  c.fillStyle="white";c.font="15px sans-serif";
  c.fillText("XL →   IL ↓",12,21);c.fillText("Dark 0   /   Light 1",12,228);
  const gas=p.kind==="gas",x=gas?gasPhysics(p,0):null,y=gas?gasPhysics(p,1):null;
  $("modelRead").textContent=gas?"Top reflection "+x.top.toFixed(3)+" → "+y.top.toFixed(3)+
    "   ·   Full-strength Δt "+(y.twt-x.twt).toFixed(2)+" ms":
    "Peak loss "+p.loss+"%   ·   Extra delay "+p.delay+" ms";
  $("modelMethod").textContent=(gas?
    "Shale-bounded sand. Negative losses increase Vp or density. Thinning reduces monitor thickness. Top and base amplitudes use impedance contrast. Deeper arrivals shift by the change in two-way time (2 × thickness / Vp).":
    "Ricker pulses follow folded, faulted horizons. An elliptical target near 1.6 s changes the monitor amplitude and time. Set regional delay and delay variation to zero to isolate the target.")+
    " First sample "+first+" ms. Noise is relative to the preset. Zero removes it.";
}
function openModel(){
  const modal=$("modelDialog");
  fillModel(activeModel||preset("gas"));
  $("scenario").onchange=()=>fillModel(preset($("scenario").value));
  $("modelInputs").oninput=previewModel;
  $("modelFile").onchange=async e=>{
    const file=e.target.files[0];e.target.value="";
    if(!file)return;
    try{
      if(file.size>50000)throw Error("Select a small model JSON file.");
      fillModel(checkedModel(JSON.parse(await file.text())));
    }catch(err){$("modelError").textContent=err.message}
  };
  for(const id of ["saveModel","baseOut","monOut","generate"]){
    $(id).onclick=()=>{
      try{
        const p=readModel();
        if(id==="generate"){if(runDemo(p))modal.close();return}
        if(id==="saveModel"){
          download((p.demoId||p.kind)+"-model.json",JSON.stringify({...p,version:releaseVersion,...shape(p),dt:2},null,2),"application/json");
          return;
        }
        const pair=synthPair(p),base=id==="baseOut";
        download((p.demoId||p.kind)+(base?"-baseline":"-monitor")+".csv",
          (base?pair.a:pair.b).map(row=>row.join(",")).join("\n"),"text/csv");
      }catch(err){$("modelError").textContent=err.message}
    };
  }
  modal.showModal();
}
