const geoAPI=typeof module!=="undefined"?require("./geology"):{geologyNames,geoFields,geologyAt,bedding};
function fieldsFor(kind,style){
  return !style||style==="classic"?modelFields[kind]:
    [...geoAPI.geoFields.filter(([key])=>kind==="gas"||key!=="taper"),...modelFields[kind]];
}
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
  if(input.geology!==undefined&&input.geology!=="classic"){
    if(typeof input.geology!=="string"||!Object.hasOwn(geoAPI.geologyNames,input.geology))throw Error("Unknown geology.");
    p.geology=input.geology;
  }
  for(const [key,label,initial,min,max] of fieldsFor(p.kind,p.geology)){
    const v=input[key]===undefined&&geoAPI.geoFields.some(f=>f[0]===key)?initial:key==="thinning"&&input[key]===undefined?0:input[key];
    if(!Number.isFinite(v)||v<min||v>max||((key==="seed"||key==="geoSeed")&&!Number.isInteger(v)))
      throw Error(label+" must be "+min+" to "+max+((key==="seed"||key==="geoSeed")?" (integer).":"."));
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
function gasPhysics(p,w,scale=1){
  const vp=p.vp*(1-w*p.drop/100),rho=p.rho*(1-w*p.densityDrop/100);
  const z=vp*rho,shale=7200;
  return {twt:2000*p.thickness*scale*(1-w*(p.thinning||0)/100)/vp,top:(z-shale)/(z+shale)};
}
function synthPair(input,inline=null){
  const p=checkedModel(input);
  const {nx,ny,nt,il,xl,first}=shape(p);
  const count=inline===null?nx*ny:nx;
  const a=Array.from({length:nt},()=>new Float32Array(count));
  const b=a.map(()=>new Float32Array(count)),keys=[];
  const surfaces={
    h1:{name:p.kind==="gas"?"Sand top":"Reflector 18",times:[]},
    h2:{name:p.kind==="gas"?"Sand base":"Reflector 21",times:[]}
  };
  let seed=p.seed;
  const noise=()=>((seed=seed*16807%2147483647)/2147483647-.5)*(p.noise/100);

  function reflect(data,i,ms,amplitude){
    const center=(ms-first)/2,radius=800/p.hz;
    for(let j=Math.max(0,Math.ceil(center-radius));j<=Math.min(nt-1,center+radius);j++){
      const u=(Math.PI*p.hz*(j-center)*.002)**2;
      data[j][i]+=amplitude*(1-2*u)*Math.exp(-u);
    }
  }
  for(let i=0;i<count;i++){
    const row=inline??Math.floor(i/nx),x=(i%nx)/nx,y=row/ny;
    const geo=p.geology?geoAPI.geologyAt({...p,taper:p.taper??0},x,y):null;
    keys.push((il+row)+"/"+(xl+i%nx));
    const weight=targetWeight(p,x,y);
    if(p.kind==="north"){
      const fault=x>.56+.11*Math.sin(5*y)?p.fault/2:0;
      const lag=p.lag/2+(.24*Math.sin(9*x+2*y)+.12*Math.cos(12*y))*(p.variation/100);
      for(let j=0;j<nt;j++){
        a[j][i]=noise()*.046;b[j][i]=noise()*.055;
      }
      for(let z=geo?-18:-3;z<(geo?54:36);z++){
        const bed=geo&&geoAPI.bedding(geo,z,Math.max(-1,Math.min(1,(z-18)*p.spacing/400)));
        const center=geo?198+((z-18)*p.spacing+bed.offset)/2:11*z+3*Math.sin(8*z)+12*Math.sin(6*x+2*y+.08*z)+5*Math.cos(10*y+3*x)+fault;
        if(z===18)surfaces.h1.times[i]=first+2*center;
        if(z===21)surfaces.h2.times[i]=first+2*center;
        const amp=geo?bed.amplitude*15:.52*Math.sin(43*z+.3)+.36*Math.cos(z*2.8);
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
    const scale=geo?.scale??1,base=gasPhysics(p,0,scale),monitor=gasPhysics(p,weight,scale),delay=monitor.twt-base.twt;
    const fault=x>.745+.045*Math.sin(8*y)?p.fault:0;
    const structure=geo?geo.shift:15*Math.sin(5*x+2*y)+7*Math.cos(8*y-3*x)+fault;
    const top=1710+structure;
    surfaces.h1.times[i]=top;
    surfaces.h2.times[i]=top+base.twt;
    for(let j=0;j<nt;j++){
      a[j][i]=noise()*.004;b[j][i]=noise()*.004;
    }
    if(geo){
      // Anchor the two background stacks outside the sand interval.
      for(const below of [false,true]){
        for(let j=0;j*p.spacing<=280;j++){
          const depth=(below?1:-1)*j*p.spacing/280;
          const bed=geoAPI.bedding(geo,below?j+23:-j,depth);
          const t=(below?1874:1614)+(below?1:-1)*j*p.spacing+.72*bed.offset;
          reflect(a,i,t,bed.amplitude);
          reflect(b,i,t+(below?delay:0),bed.amplitude);
        }
      }
    }else{
      // Stock overburden and deeper reflectors. Only deeper arrivals see the pushdown.
      for(let z=0;z<19;z++){
        const below=z>=10;
        const t=(below?1865+(z-10)*27:1414+z*26)+structure*.65+5*Math.sin(7*x+z*1.7+y*4);
        const amp=.032*Math.sin(3.8*z+.4)+.021*Math.cos(7*z+2*y-x);
        reflect(a,i,t,amp);reflect(b,i,t+(below?delay:0),amp);
      }
    }
    for(const [data,state] of [[a,base],[b,monitor]]){
      reflect(data,i,top,state.top);
      reflect(data,i,top+state.twt,-state.top);
    }
  }
  return {a,b,keys,first,surfaces};
}
if(typeof module!=="undefined"){
  const {makeCatalog}=require("./catalog");
  module.exports={preset,synthPair,gasPhysics,targetWeight,checkedModel,makeCatalog,modelGates};
}
const catalogAPI=typeof module!=="undefined"?require("./catalog"):{footprints,footprintWeight,makeCatalog};
const catalog=catalogAPI.makeCatalog(preset);
function demoEntry(p){return catalog.find(row=>row.id===p.demoId)}
function modelName(p){
  const item=demoEntry(p);
  return item?item.group+" · "+item.name:p.pattern?footprints[p.pattern][0]:p.kind==="gas"?"Gas plume reservoir":"North Sea model";
}

const gasGates=[
  {surface:"h1",start:-220,end:-80},
  {surface:"between",start:-38,end:44},
  {surface:"h2",start:138,end:250}
];
function configureModelWindows(surfaces,gas){
  const windows=modelGates(gas);
  restoreWindows({...windowSettings(),windows,surfaces});
  if(!gas)return;
  $("attribute").value="residual";
  $("lagRadius").value="12";
  $("target").value="1";
}
function modelGates(gas){
  return gas?gasGates:[
    {surface:"h1",start:-270,end:-120},
    {surface:"between",start:-60,end:42}
  ];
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
    w.surface!==gasGates[i].surface||w.start!==gasGates[i].start||w.end!==gasGates[i].end);
  if(bar.hidden)return;
  bar.querySelectorAll("button").forEach((b,i)=>b.setAttribute("aria-pressed",i===state.i&&
    (i===2?state.attr==="relative"&&state.refIndex===0:state.attr==="residual")));
  const p=activeModel,{nx,ny}=shape(p),x=k%nx/nx,y=Math.floor(k/nx)/ny;
  const scale=p.geology?geoAPI.geologyAt(p,x,y).scale:1;
  const predicted=gasPhysics(p,targetWeight(p,x,y),scale).twt-gasPhysics(p,0,scale).twt;
  $("tourName").textContent=p.geology?geoAPI.geologyNames[p.geology]:p.pattern?footprints[p.pattern][0]:"Gas plume";
  $("gasNote").textContent="Local sand "+(p.thickness*scale).toFixed(1)+" m · Model Δt "+predicted.toFixed(2)+" ms · W3 vs W1";
}
function runDemo(input){
  const p=checkedModel(input);
  if(typeof A!=="undefined"&&(!activeModel||horizons.some(layer=>layer.points.size)||$("notes").value||winResult?.results[0]?.operator)
    &&!confirm("Replace the current surveys and unsaved work? Save a copy in Projects first."))return false;
  const gas=p.kind==="gas";
  const result=synthPair(p);
  keys=result.keys;
  sourceInfo=gas?"Synthetic · "+modelName(p)+" · "+p.thickness+" m sand · "+p.hz+" Hz":
    "Synthetic · regular IL/XL grid · nominal monitor delay "+p.lag+" ms";
  if(p.geology)sourceInfo+=" · "+geoAPI.geologyNames[p.geology];
  $("lagRadius").value="4";
  $("minPeak").value="0.7";
  $("fenceMode").value="difference";
  $("fenceGain").value=1;
  $("clipMap").value="robust";
  $("palette").selectedIndex=0;
  loadPair(result.a,result.b,2,result.first,modelName(p),p,result.surfaces);
  document.querySelector("main").scrollTop=0;
  return true;
}
function readModel(){
  const kind=$("scenario").value;
  const pattern=kind==="gas"?$("footprintType").value:"";
  const geology=$("geology").value;
  return checkedModel({kind,geology,pattern,demoId:$("scenario").dataset.recipe,...Object.fromEntries(fieldsFor(kind,geology).map(([key])=>[key,$("model-"+key).valueAsNumber]))});
}
function fillModel(p){
  $("scenario").value=p.kind;
  $("scenario").dataset.recipe=p.demoId||"";
  $("footprintLabel").hidden=p.kind!=="gas";
  $("footprintType").replaceChildren(new Option("Original plume",""),...Object.entries(footprints).map(([id,[name]])=>new Option(name,id)));
  $("footprintType").value=p.pattern||"";
  $("footprintType").onchange=()=>{$("scenario").dataset.recipe="";previewModel()};
  $("geology").replaceChildren(...Object.entries(geoAPI.geologyNames).map(([id,name])=>new Option(name,id)));
  $("geology").value=p.geology||"classic";
  $("geology").onchange=()=>{
    const next={kind:p.kind,geology:$("geology").value,pattern:$("footprintType").value};
    for(const [key] of fieldsFor(p.kind,p.geology))next[key]=$("model-"+key).valueAsNumber;
    fillModel(next);
  };
  const fields=fieldsFor(p.kind,p.geology).map(([key,text,initial,min,max])=>{
    const label=document.createElement("label"),el=document.createElement("input");
    el.type="number";el.min=min;el.max=max;el.step=(key==="seed"||key==="geoSeed")?1:"any";
    el.value=p[key]??initial;el.id="model-"+key;el.title=min+" – "+max;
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
  drawBaseline(p,$("geoPreview"));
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
    (gas&&p.geology?" Thickness variation tapers the sand from the entered maximum.":"")+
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

// Run the same forward model on a single noise-free inline for the editor and gallery.
function drawBaseline(p,canvas){
  const {nx,ny,nt,il}=shape(p),row=Math.round(p.cy*ny/100);
  const {a}=synthPair({...p,noise:0},row);
  const ctx=canvas.getContext("2d");
  canvas.width=nx;canvas.height=nt;
  const img=ctx.createImageData(nx,nt);
  let power=0;
  for(const samples of a)for(const value of samples)power+=value*value;
  const gain=58/Math.max(1e-8,Math.sqrt(power/(nx*nt)));
  for(let j=0;j<nt;j++)for(let i=0;i<nx;i++){
    const v=Math.max(-1,Math.min(1,a[j][i]*gain/128));
    const c=245*(1-Math.abs(v));
    img.data.set(v>0?[c+155*v,c+43*v,c+26*v,255]:[c-18*v,c-64*v,c-118*v,255],4*(j*nx+i));
  }
  ctx.putImageData(img,0,0);
  canvas.previousElementSibling.textContent=geoAPI.geologyNames[p.geology||"classic"]+" · Baseline IL "+(il+row)+" · noise off";
}
