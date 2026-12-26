// Desktop commands share the same handlers as the document views.
const glyphs = {
 dock:'M3 4H21V20H3Z M9 4V20 M3 9H9',
 folder:'M2 19V5H10L12 8H22V19Z M2 11H22',
 import:'M4 14V20H20V14 M12 3V15 M7 10L12 15 17 10',
 export:'M4 14V20H20V14 M12 15V3 M7 8L12 3 17 8',
 demos:'M3 3H10V10H3Z M14 3H21V10H14Z M3 14H10V21H3Z M14 14H21V21H14Z',
 reservoir:'M2 6Q7 2 12 6T22 6M2 12Q7 8 12 12T22 12M2 18Q7 14 12 18T22 18',
 model:'M2 6H8L11 2L14 10L17 6H22M3 15H21M3 20H21M9 13V17M16 18V22',
 demo:'M4 8A9 9 0 1 1 4 16 M4 3V9H10',
 maps:'M3 5L9 3 15 5 21 3V19L15 21 9 19 3 21Z M9 3V19 M15 5V21',
 section:'M2 4H22V20H2Z M3 13H6L8 8 11 17 14 6 17 13H21',
 fft:'M3 3V21H22 M6 17L9 12 11 4 14 13 17 11 21 18',
 gate:'M3 4H21 M3 20H21 M6 8H18V16H6Z M10 8V16 M14 8V16',
 filter:'M5 3V9 M5 13V21 M3 9H7V13H3Z M12 3V14 M12 18V21 M10 14H14V18H10Z M19 3V6 M19 10V21 M17 6H21V10H17Z',
 qc:'M10 3A7 7 0 1 0 10.01 3 M15 15L21 21 M7 10L9 12 13 8',
 report:'M5 2H15L20 7V22H5Z M14 3V8H19 M9 12H16 M9 16H16',
 pick:'M3 18L16 5 20 9 7 22H3Z M14 7L18 11 M2 10H7 M15 18H22',
 cube:'M12 2L22 7V17L12 22 2 17V7Z M2 7L12 12 22 7 M12 12V22'
};
function symbolFor(key){
  return '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" stroke-width="1.65"><path d="'+glyphs[key]+'"/></svg>';
}
function desktopButton(label,key,action){
  const b=document.createElement("button");
  b.className="ico-"+key;
  b.innerHTML=symbolFor(key);
  b.append(label);
  b.title=label;
  b.onclick=action;
  return b;
}
function openPanel(q){
  $("focusPane").selectedIndex=q;
  show("sections");
  layoutSections();
}
function setupThemes(){
  const palettes=[
    ["marine","Marine Blue","#254968","#193247","#10202e"],
    ["graphite","Graphite","#43474d","#2d3034","#191b1d"],
    ["teal","Deep Teal","#235454","#183939","#102626"],
    ["silver","Silver","#404952","#d6dbe0","#f5f6f8"],
    ["workstation","Workstation","#084c89","#d7dfe7","#f6f8fb"],
    ["dark","Dark","#0b141f","#152231","#56dfc5"]
  ];
  const panel=$("themes"),trigger=$("theme"),choices=$("choices");
  function apply(id){
    const item=palettes.find(p=>p[0]===id)||palettes[0];
    const [key,name,base]=item;
    const root=document.documentElement;
    root.dataset.theme=key;
    root.toggleAttribute("data-mono",key!=="dark"&&key!=="workstation");
    root.style.setProperty("--base",base);
    trigger.title="Workspace theme · "+name;
    for(const button of choices.children)
      button.setAttribute("aria-pressed",String(button.value===key));
  }
  for(const [id,name,...tones] of palettes){
    const button=document.createElement("button"),swatch=document.createElement("span");
    button.value=id;
    swatch.style.background="linear-gradient(90deg,"+tones[0]+" 40%,"+tones[1]+" 40% 70%,"+tones[2]+" 70%)";
    button.append(swatch,name);
    button.onclick=()=>{
      apply(id);
      try{localStorage.setItem("strata.theme",id)}catch{}
      panel.hidePopover();
      trigger.focus();
      draw();
    };
    choices.append(button);
  }
  let stored;
  try{stored=localStorage.getItem("strata.theme")}catch{}
  apply(stored);
  panel.addEventListener("beforetoggle",e=>{
    if(e.newState==="open"){
      const rect=trigger.getBoundingClientRect();
      panel.style.top=(rect.bottom+3)+"px";
      panel.style.right=Math.max(6,Math.min(innerWidth-288,innerWidth-rect.right))+"px";
    }
  });
}
function setupDesktop(){
  setupThemes();
  $("dock").innerHTML=symbolFor("dock");
  $("dock").onclick=()=>{
    const shut=document.body.classList.toggle("closed");
    $("dock").setAttribute("aria-expanded",String(!shut));
    draw();
  };
  const compact=matchMedia("(max-width:899px)");
  compact.addEventListener("change",event=>{
    if(event.matches&&!document.body.classList.contains("closed"))$("dock").click();
  });
  if(compact.matches) {
    document.body.classList.add("closed");
    $("dock").setAttribute("aria-expanded","false");
  }
  $("tree").addEventListener("click", e=>{
    if(innerWidth<900 && e.target.closest("button")) $("dock").click();
  });
  const groups=[
    ["Project",["Projects","folder",projects],["Import","import",()=>$("modal").showModal()],["Demo library","demos",openDemoLibrary],["North Sea","demo",()=>runDemo(preset("north"))],["Gas plume","reservoir",()=>runDemo(preset("gas"))],["Synthetic modeling","model",openModel]],
    ["Interpretation",["4D analysis","cube",()=>show("lab")],["Window maps","maps",()=>show("windows")],["Sections","section",()=>openPanel(0)],["Pick horizon","pick",()=>{openPanel(1);showPickDock(true);togglePick(true)}],["Auto track","pick",()=>{openPanel(1);openTracker()}]],
    ["Processing",["Wavelets","fft",()=>show("signatures")],["Set windows","gate",()=>{if(view!=="lab"&&view!=="signatures")show("windows");openSetup("windowDialog")},"editWindows"],["1D matching operator","filter",()=>{if(view!=="lab"&&view!=="signatures")show("windows");openSetup("operatorDialog")},"editOperator"],["Spectra","fft",()=>show("frequency")]],
    ["Quality control",["Deliverables","report",openDelivery],["Trace QC","qc",()=>show("quality")],["Report","report",()=>show("report")],["Export CSV","export",()=>exportActive()]]
  ];
  for(const [title,...items] of groups){
    const group=document.createElement("div");
    group.dataset.group=title;
    for(const [label,key,fn,id] of items){
      const b=desktopButton(label,key,fn);
      if(id)b.id=id;
      group.append(b);
    }
    $("ribbon").append(group);
  }
  for(const [label,...items] of [
    ["Seismic surveys",["Baseline","cube",()=>openPanel(1)],["Monitor","cube",()=>openPanel(2)],["4D difference","cube",()=>openPanel(3)]],
    ["Interpretation",["Linked sections","section",()=>openPanel(0)],["Window maps","maps",()=>show("windows")],["Horizon picks","pick",()=>{openPanel(1);showPickDock(true);togglePick(true)}]],
    ["Results",["Trace spectra","fft",()=>show("frequency")],["Trace QC","qc",()=>show("quality")],["Report","report",()=>show("report")],["4D analysis","cube",()=>show("lab")],["Wavelets","fft",()=>show("signatures")]]
  ]){
    const group=document.createElement("details");
    group.open=true;
    group.innerHTML="<summary>"+symbolFor("folder")+label+"</summary>";
    for(const item of items)group.append(desktopButton(...item));
    $("tree").append(group);
  }
  for(const el of document.querySelectorAll("nav button")){
    el.insertAdjacentHTML("afterbegin",symbolFor(({signatures:"fft",lab:"cube",windows:"maps",sections:"section",frequency:"fft",quality:"qc",report:"report"})[el.dataset.view]));
  }
}
function properties(id,rows){
  const children=[];
  for(const [key,value] of rows){
    const dt=document.createElement("dt"),dd=document.createElement("dd");
    dt.textContent=key;
    dd.textContent=value;
    children.push(dt,dd);
  }
  $(id).replaceChildren(...children);
}
function exportActive(){
  if(view==="windows")return exportWindows();
  if(view==="frequency")return $("freqSave").click();
  if(view==="signatures")return exportSignatures();
  if(view==="lab")return saveLab();
  save();
}
function updateDesktop(flagged){
  const action=$("ribbon").querySelector(".ico-export");
  action.disabled=(["windows","lab"].includes(view)&&!winResult)||
    (view==="signatures"&&$("sigExport").disabled)||(view==="frequency"&&$("freqSave").disabled);
  action.title="Export "+({windows:"all window maps",frequency:"trace spectrum",signatures:"wavelets",lab:"4D attributes"}[view]||"global trace QC")+" as CSV";
  $("docTitle").textContent=projectName;
  $("dataIdentity").textContent=sourceInfo;
  $("ribbon").querySelectorAll("button").forEach(b=>b.classList.toggle("engaged",b.title===document.querySelector("nav button[aria-pressed=true]")?.textContent.trim()));
  if(view==="signatures")$("readTime").textContent="Statistical estimate · Assumed phase "+$("sigPhase").value+"°";
  $("runStatus").textContent=grid.volume?"3D survey pair":"2D section pair";
  $("readTime").textContent=fmt(time(l))+" – "+fmt(time(h))+" ms    |    Shift "+fmt(s*dt)+" ms    |    "+flagged+" flagged";
  properties("props",[["Traces",n.toLocaleString()],["Samples",m.toLocaleString()],["Interval",dt+" ms"],["Start",fmt(t0)+" ms"],["End",fmt(time(m-1))+" ms"]]);
  properties("live",[[grid.volume?"IL / XL":"Trace",grid.volume?keys[k]:k+1],["Trace NRMS",Number.isFinite(stats[k][0])?stats[k][0].toFixed(2)+"%":"—"],["Trace r",Number.isFinite(stats[k][2])?stats[k][2].toFixed(3):"—"]]);
  if(view==="signatures")$("readTime").textContent="Statistical estimate · Assumed phase "+$("sigPhase").value+"°";
  if(view==="lab"&&winResult&&labState){
    const z=labState.rows[k];
    $("readTime").textContent="W"+(labState.i+1)+"   |   Shift "+fmt(s*dt)+" ms   |   "+(labState.post?"Matched":"Before FIR");
    properties("live",[[grid.volume?"IL / XL":"Trace",grid.volume?keys[k]:k+1],["NRMS",shortNum(z?.nrms)+"%"],["Delay (ms)",screening(z,labState.cut)==="ok"?shortNum(z.delay):"—"],["Peak r",shortNum(z?.peak)]]);
  }
  const index=view==="sections"?($("focusPane").selectedIndex||4)-1:({signatures:10,lab:9,windows:4,frequency:6,quality:7,report:8})[view];
  document.querySelectorAll("#tree button").forEach((b,i)=>b.classList.toggle("selected",i===index));
}
