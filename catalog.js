// Coordinates are fractions of the synthetic IL/XL grid, relative to target center.
const footprints={
  lens:["Elliptical lens","A smooth, isolated anomaly with a quiet perimeter."],
  channel:["Meandering channel","Follow the narrow sinuous axis from west to east."],
  braid:["Braided channels","Compare the two branches where the channels split and reconnect."],
  delta:["Delta distributaries","Trace three diverging fingers from one feeder."],
  ring:["Annular front","Compare the affected rim with the quiet central island."],
  rim:["Crescent front","The strongest change follows an incomplete expanding arc."],
  pair:["Twin injectors","Two separate buildup centers leave a saddle between them."],
  line:["Line drive","A broad, advancing band connects five overlapping centers."],
  wells:["Five-spot pattern","Compare the central body with four smaller satellite lobes."],
  block:["Fault compartment","Two oblique barriers truncate the response."],
  leak:["Leaky fault","A weaker extension crosses a barrier at a narrow opening."],
  stair:["Stepped compartments","Three blocks have progressively smaller changes."],
  ridge:["Axial ridge","A narrow diagonal fairway follows an elongated crest."],
  fan:["Submarine fan","A confined feeder broadens into a lobate fan."],
  flank:["Flank encroachment","Two opposing fronts leave a quieter unswept crest."],
  fingers:["Viscous fingers","Parallel fingers extend different distances from one front."],
  fracture:["Fracture corridors","Intersecting narrow streaks localize the response."],
  patch:["Patchy sweep","Small unswept pockets interrupt a broader flood."],
  bypass:["Bypassed island","A quiet inclusion diverts an otherwise continuous response."],
  reef:["Reef margin","An irregular outer rim encloses a partly affected interior."]
};
function footprintWeight(id,x,y){
  const bell=(u,v)=>Math.exp(-u*u-v*v);
  const step=z=>1/(1+Math.exp(-125*z));
  const r=Math.hypot(x,y),a=Math.atan2(y,x);
  const u=y+.11*Math.sin(13*x),v=x+.24*y;
  const taper=Math.exp(-((x/.39)**6));
  switch(id){
    case "lens":return bell(x/.25,y/.18);
    case "channel":return taper*bell(u/.062,0);
    case "braid":return taper*Math.max(bell(u/.048,0),.82*bell((y-.14*Math.sin(12*x))/.043,0));
    case "delta":return taper*Math.max(...[-1,0,1].map(j=>bell((y-j*.83*Math.max(x+.09,0)-.022*Math.sin(22*x+j))/.049,0)));
    case "ring":return bell((r-.235)/.067,0);
    case "rim":return bell((r-.29)/.066,0)*step(.065-x)*(.8+.2*Math.cos(3*a));
    case "pair":return Math.max(bell((x+.175)/.126,(y-.07)/.16),.86*bell((x-.175)/.15,(y+.09)/.11));
    case "line":return Math.max(...[-2,-1,0,1,2].map(j=>bell((x-.15*j)/.126,(y-.14*x)/.13)));
    case "wells":return Math.max(bell(x/.13,y/.13),.82*bell((Math.abs(x)-.21)/.094,(Math.abs(y)-.21)/.092));
    case "block":return bell(x/.32,y/.30)*step(v+.10)*step(.16-v);
    case "leak":return Math.max(bell((x+.09)/.20,y/.24)*step(.06-v),.68*bell((x-.12)/.22,(y+.05*Math.sin(17*x))/.055));
    case "stair":return bell(x/.38,y/.26)*(.32+.36*step(.12-v)+.32*step(-.1-v))*step(.32-Math.abs(v));
    case "ridge":return bell((x-y)/.48,(y+.82*x-.03*Math.cos(13*x))/.075);
    case "fan":return taper*bell((y+.05*Math.sin(10*x))/(.039+.45*Math.max(0,x+.24)),0)*(.84+.16*Math.cos(44*y+8*x));
    case "flank":return bell((Math.abs(y)-.22+.05*Math.cos(x*13))/.085,x/.34);
    case "fingers":return Math.max(...[-2,-1,0,1,2].map(j=>bell((y-.107*j-.023*Math.sin(x*18+j))/.041,0)*step(.24+.14*Math.cos(j*2)-x)*step(x+.36)));
    case "fracture":return Math.max(bell((x-.45*y)/.032,y/.37),.85*bell((y+.58*x)/.042,x/.31),.7*bell((x+.20-.45*y)/.026,y/.24));
    case "patch":return Math.exp(-((r/.31)**4))*(.57+.30*Math.sin(29*x+9*y)*Math.cos(25*y)+.13*Math.sin(47*y-14*x));
    case "bypass":return bell(x/.35,y/.21)*(1-bell((x-.036)/.11,(y+.015)/.092));
    case "reef":return Math.max(.32*bell(x/.17,y/.17),bell((r-.255-.038*Math.sin(5*a)-.025*Math.cos(9*a))/.047,0));
    default:throw Error("Unknown synthetic footprint.");
  }
}

// Illustrative end members, not an inversion from fluid saturation or pressure.
const processes=[
  ["gas","Gas injection","A softer, lighter sand strengthens the top reflection and delays deeper events.",{drop:18,densityDrop:6,thickness:80,hz:32}],
  ["water","Water replacement","A faster, denser monitor sand weakens the negative top reflection. Compare the earlier arrivals below it.",{vp:2750,rho:2.16,drop:-10,densityDrop:-6,thickness:75,hz:38}],
  ["thermal","Thermal softening","A thick interval slows with little density change. Check the strong positive W3 delay.",{vp:2850,rho:2.19,drop:20,densityDrop:1,thickness:95,hz:24}],
  ["compact","Compaction","Thinning and increased velocity move the base and deeper reflectors upward in time.",{vp:2940,rho:2.23,drop:-5,densityDrop:-3,thinning:8,thickness:90,hz:36}],
  ["density","Density only","Impedance changes at constant velocity and thickness. W3 should remain close to zero.",{drop:0,densityDrop:11,thickness:60,hz:42,noise:40}],
  ["flip","Polarity reversal","The monitor impedance crosses the shale impedance. Look for negative zero-lag similarity in W2.",{vp:3080,rho:2.26,drop:-9,densityDrop:-4,thickness:55,hz:34}]
];
const exercises=[
 ["bright","Amplitude loss","Isolate an 85% target amplitude reduction.",{lag:0,variation:0,delay:0,loss:85},"db"],
 ["late","Delayed target","A late localized event without amplitude scaling.",{loss:0,lag:0,variation:0,delay:7},"residual"],
 ["early","Early target","Reverse the sign of the target shift and compare waveforms.",{loss:0,lag:0,variation:0,delay:-7},"residual"],
 ["static","Uniform static","Use Auto-align in Sections to recover the 6 ms monitor lag.",{lag:6,loss:0,variation:0,delay:0},"delay"],
 ["drift","Spatial timing drift","Variable acquisition timing can create apparent 4D anomalies.",{lag:0,variation:200,loss:0,delay:0},"delay"],
 ["mask","Weak signal in noise","Compare a subtle target against a high repeatability noise floor.",{lag:0,variation:0,delay:.8,loss:12,noise:285},"nrms"],
 ["quiet","Noise floor","Only the independent noise differs. Compare the map against a true anomaly.",{lag:0,variation:0,delay:0,loss:0,noise:170},"nrms"],
 ["broad","Broad wavelet","A low-frequency wavelet blends closely spaced events.",{width:6.8,loss:70,delay:5,lag:0},"residual"],
 ["sharp","Narrow wavelet","A sharper wavelet resolves the same changing reflectors.",{width:2.1,loss:70,delay:5,lag:0},"residual"],
 ["offset","Fault intersection","The target straddles a large step in reflector time.",{fault:40,cx:58,cy:65,delay:5,loss:80,lag:0},"nrms"],
 ["small","Compact anomaly","A small target tests lateral resolution and ROI selection.",{extent:32,cx:30,cy:40,loss:92,lag:0,delay:4},"residual"],
 ["regional","Regional change","A broad change makes stable reference selection more difficult.",{extent:180,loss:65,delay:4,lag:0,variation:0},"amp"]
];
function makeCatalog(preset){
  const list=[
    {id:"north",group:"Originals",name:"North Sea",note:"Folded horizons, regional timing drift and a localized amplitude change.",params:preset("north")},
    {id:"gas",group:"Originals",name:"Gas plume",note:"A fault-limited plume with a strong reservoir response and deeper pushdown.",params:preset("gas")}
  ];
  const styles=["arch","valley","fold","wedge","dome","basin","horst","tilt","graben","roll",
    "tilt","graben","arch","wedge","roll","valley","fold","basin","horst","dome"];
  function setting(i){
    return {geology:styles[i],azimuth:(i*29)%81-40,geoSeed:19+i*7,spacing:17+i*7%17,relief:46+i*5%19};
  }
  let index=0;
  for(const [pattern,[name,desc]] of Object.entries(footprints)){
    const geology=setting(index++);
    for(const [code,group,info,values] of processes){
      const id=code+"-"+pattern;
      list.push({id,group,name,note:desc+" "+info,attr:code==="flip"?"corr":"residual",
        params:{...preset("gas"),...values,...geology,taper:25+index%5*6,pattern,demoId:id}});
    }
  }
  index=0;
  for(const [code,name,note,values,attr] of exercises){
    const id="qc-"+code;
    list.push({id,group:"Repeatability QC",name,note,attr,params:{...preset("north"),...values,...setting(index++),demoId:id}});
  }
  return list;
}
if(typeof module!=="undefined")module.exports={footprints,footprintWeight,makeCatalog};

function setupDemoLibrary(){
  const modal=$("demoLibrary"),list=$("demoRows"),search=$("demoSearch"),group=$("demoGroup");
  let chosen=catalog[0],visible=[];
  for(const groupName of new Set(catalog.map(item=>item.group))){
    const count=catalog.filter(item=>item.group===groupName).length;
    group.add(new Option(groupName+" ("+count+")",groupName));
  }
  function url(id){
    const u=new URL(location.href);
    u.search="";u.hash="";u.searchParams.set("demo",id);
    return u.href;
  }
  function select(item){
    chosen=item;
    for(const row of list.children)row.setAttribute("aria-pressed",String(row.value===item.id));
    const p=item.params,gas=p.kind==="gas";
    drawBaseline(p,$("demoSection"));
    $("demoName").textContent=item.name;
    $("demoType").textContent=item.group;
    $("demoNote").textContent=item.note;
    $("demoLink").href=url(item.id);
    $("copyDemo").textContent="Copy link";
    const info=gas?[
      ["Sand",p.thickness+" m"],["Frequency",p.hz+" Hz"],
      ["Vp change",(-p.drop)+"%"],["Density change",(-p.densityDrop)+"%"],
      ["Thinning",p.thinning+"%"],["Full-strength Δt",(gasPhysics(p,1).twt-gasPhysics(p,0).twt).toFixed(2)+" ms"]
    ]:[
      ["Loss",p.loss+"%"],["Target delay",p.delay+" ms"],["Regional delay",p.lag+" ms"],
      ["Fault",p.fault+" ms"],["Noise",p.noise+"%"],["Width",p.width+" samples"]
    ];
    properties("demoProperties",info);
    const canvas=$("demoPlan"),ctx=canvas.getContext("2d");
    const {nx,ny}=shape(p);
    canvas.width=nx;canvas.height=ny;
    const img=ctx.createImageData(nx,ny);
    const localized=gas||p.delay||p.loss;
    for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){
      const w=localized?targetWeight(p,x/nx,y/ny):p.variation?
        (.5+.33*Math.sin(9*x/nx+2*y/ny)+.16*Math.cos(12*y/ny)):1;
      img.data.set(color(w),4*(y*nx+x));img.data[4*(y*nx+x)+3]=255;
    }
    ctx.putImageData(img,0,0);
    $("demoLegend").textContent=localized?"Prescribed footprint · 0 to 1":p.variation?"Regional timing pattern · relative":"Survey-wide effect";
  }
  function filter(){
    const tokens=search.value.toLowerCase().trim().split(/\s+/);
    visible=catalog.filter(item=>(!group.value||item.group===group.value)&&
      tokens.every(t=>[item.group,item.name,item.id,item.note,geoAPI.geologyNames[item.params.geology||"classic"]].join(" ").toLowerCase().includes(t)));
    $("demoCount").textContent=visible.length+" of "+catalog.length;
    list.replaceChildren();
    $("demoDetail").hidden=!visible.length;
    $("demoEmpty").hidden=!!visible.length;
    for(const item of visible){
      const row=document.createElement("button"),type=document.createElement("span");
      row.value=item.id;type.textContent=item.group;
      row.append(item.name,type);
      row.onclick=()=>select(item);
      row.onkeydown=e=>{
        if(!["ArrowDown","ArrowUp"].includes(e.key))return;
        e.preventDefault();
        const next=e.key==="ArrowUp"?row.previousElementSibling:row.nextElementSibling;
        if(next){next.focus();next.click()}
      };
      list.append(row);
    }
    if(visible.length){
      select(visible.includes(chosen)?chosen:visible[0]);
      list.scrollTop=0;
      const current=list.querySelector('[aria-pressed=true]');
      if(current.offsetTop>list.clientHeight)list.scrollTop=current.offsetTop-45;
    }
  }
  search.oninput=group.onchange=filter;
  $("clearDemos").onclick=()=>{search.value=group.value="";filter();search.focus()};
  $("copyDemo").onclick=async()=>{
    try{await navigator.clipboard.writeText(url(chosen.id));$("copyDemo").textContent="Copied"}
    catch{prompt("Copy this demo URL",url(chosen.id))}
  };
  $("openDemo").onclick=()=>{
    if(runDemo(chosen.params)){
      modal.close();
      history.replaceState(null,"",url(chosen.id));
    }
  };
  $("editDemo").onclick=()=>{modal.close();openModel();fillModel(chosen.params)};
  modal.addEventListener("close",()=>{
    if(new URLSearchParams(location.search).get("demo")==="library")
      history.replaceState(null,"",url(activeModel?.demoId||activeModel?.kind||"north"));
  });
  modal.addEventListener("demo-open",()=>{
    const id=activeModel?.demoId||activeModel?.kind;
    chosen=catalog.find(item=>item.id===id)||catalog[0];
    group.value=search.value="";
    modal.showModal();filter();search.focus();
  });
}
function openDemoLibrary(){
  $("demoLibrary").dispatchEvent(new Event("demo-open"));
}
