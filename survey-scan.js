// The worker retains only per-trace attributes after each bounded read.
if(typeof importScripts==="function"){
  const tag=self.location.search;
  importScripts("reader.js"+tag,"science.js"+tag);
}
const scanReader=typeof module!=="undefined"?require("./reader"):{layout,segy,inspectPair};
const scanLag=typeof module!=="undefined"?require("./science").lagAnalysis:lagAnalysis;
const scanFlags=["ok","dead or dummy","zero energy","short gate","no variance","search limit","unresolved","ambiguous","low peak"];
async function scanHeaders(files,start,end){
  const heads=await Promise.all(files.map(async f=>scanReader.layout(await f.slice(0,3600).arrayBuffer(),f.size)));
  const [a,b]=heads;
  if(a.n!==b.n||a.m!==b.m||a.d!==b.d||!!a.rev!==!!b.rev)
    throw Error("Scan needs the same trace count, sample count, interval and header revision.");
  if(a.n>1000000)throw Error("Scan supports up to 1,000,000 traces per file.");
  const count=(end??a.m)-start+1;
  if(!Number.isInteger(start)||!Number.isInteger(count)||start<1||start+count-1>a.m||count<2||count>16000)
    throw Error("Choose 2–16,000 samples within 1–"+a.m+".");
  return {heads,count,sample:start-1};
}
async function scanRead(files,geometry,offset,length){
  return Promise.all(files.map(async(f,k)=>{
    const h=geometry.heads[k],pos=h.first+h.stride*offset;
    const buf=await f.slice(pos,pos+length*h.stride).arrayBuffer();
    return scanReader.segy(buf,{...h,first:0,n:length},geometry);
  }));
}
function indexedGrid(il,xl){
  const n=il.length;
  if(!il.some(Boolean)&&!xl.some(Boolean))return {width:n,height:1,index:null};
  const levels=v=>[...new Set(v)].sort((a,b)=>a-b);
  const y=levels(il),x=levels(xl);
  if(y.length*x.length!==n)throw Error("IL/XL coverage is not rectangular. Use Import pair for a smaller regular block.");
  const ys=new Map(y.map((v,i)=>[v,i])),xs=new Map(x.map((v,i)=>[v,i]));
  const index=new Int32Array(n).fill(-1);
  for(let i=0;i<n;i++){
    const cell=ys.get(il[i])*x.length+xs.get(xl[i]);
    if(index[cell]!==-1)throw Error("Duplicate IL/XL bin at trace "+(i+1)+".");
    index[cell]=i;
  }
  return {width:x.length,height:y.length,index};
}
async function scanPair(files,settings,progress=()=>{}){
  const {start,end,radius,cut}=settings,g=await scanHeaders(files,start,end);
  const {heads,count}=g,[head]=heads,n=head.n;
  if(!Number.isInteger(radius)||radius<1||radius>16||!(cut>=0&&cut<=1))throw Error("Invalid delay screening.");
  const chunk=Math.min(4096,Math.floor(250000/count),Math.floor(8000000/Math.max(...heads.map(h=>h.stride))));
  const out={n,count,first:start,last:start+count-1,dt:head.d,full:head.m,settings,compared:0,
    capacity:Math.min(16000,Math.floor(2000000/count),Math.floor(128000000/Math.max(...heads.map(h=>h.stride)))),
    il:new Int32Array(n),xl:new Int32Array(n),flag:new Uint8Array(n),chunk};
  for(const name of ["nrms","corr","residual","delay","peak","amp"])out[name]=new Float64Array(n).fill(NaN);
  let xx=0,yy=0,dd=0,live=0;
  const x=new Float64Array(count),y=new Float64Array(count);
  for(let pos=0;pos<n;){
    const length=Math.min(n-pos,chunk)-(n-pos===chunk+1?1:0);
    const [a,b]=await scanRead(files,g,pos,length);
    if(pos===0)out.time=a.t;
    if(a.t!==out.time||b.t!==out.time)throw Error("Time origins differ at trace "+(pos+1)+".");
    const qc=scanReader.inspectPair(a,b,"scan",[],true);
    if(qc.mismatch||qc.unitsMismatch)throw Error("CDP coordinate conflict at trace "+(pos+qc.coordinateIssues[0].trace)+". Verify registration.");
    out.compared+=qc.compared;
    for(let i=0;i<length;i++){
      const j=i+pos;
      if(a.keys[i]!==b.keys[i])throw Error("IL/XL differs at trace "+(j+1)+". Full scans require identical trace order.");
      if(a.keys[i]){
        const [il,xl]=a.keys[i].split("/").map(Number);
        out.il[j]=il;out.xl[j]=xl;
      }
      if(qc.excluded[i]){out.flag[j]=a.dead[i]||b.dead[i]?1:2;continue}
      let aa=0,bb=0,ab=0,diff=0;
      for(let t=0;t<count;t++){
        const u=x[t]=a.data[t][i],v=y[t]=b.data[t][i];
        aa+=u*u;bb+=v*v;ab+=u*v;diff+=(u-v)**2;
      }
      xx+=aa;yy+=bb;dd+=diff;live++;
      out.nrms[j]=200*Math.sqrt(diff)/(Math.sqrt(aa)+Math.sqrt(bb));
      out.corr[j]=Math.max(-1,Math.min(1,ab/Math.sqrt(aa)/Math.sqrt(bb)));
      out.amp[j]=100*(Math.sqrt(bb)/Math.sqrt(aa)-1);
      out.residual[j]=Math.sqrt(diff/count);
      const lag=scanLag(x,y,radius,head.d);
      out.peak[j]=lag.peak??NaN;
      const flag=lag.flag==="ok"&&lag.peak<cut?"low peak":lag.flag;
      out.flag[j]=scanFlags.indexOf(flag);
      if(flag==="ok")out.delay[j]=lag.delay;
    }
    pos+=length;progress(pos,n);
  }
  if(!live)throw Error("No live trace pairs in the selected interval.");
  out.grid=indexedGrid(out.il,out.xl);
  out.live=live;out.pooled=200*Math.sqrt(dd)/(Math.sqrt(xx)+Math.sqrt(yy));
  out.flags=scanFlags;
  return out;
}
// Gather arbitrary bins in baseline file order, coalescing adjacent records.
async function gatherPair(files,settings,ids,preview=false){
  const geometry=await scanHeaders(files,settings.start,settings.end);
  const {heads,count,sample}=geometry,n=ids.length;
  if(n<2||n>16000||n*count>2000000||heads.some(h=>n*h.stride>128000000))
    throw Error("Select a smaller rectangle with at least two traces.");
  for(let j=0;j<n;j++)if(!Number.isInteger(ids[j])||ids[j]<0||ids[j]>=heads[0].n||(j&&ids[j]<=ids[j-1]))
    throw Error("Invalid source trace selection.");
  const [a,b]=await Promise.all(files.map(async(file,k)=>{
    const h=heads[k],data=new Uint8Array(n*h.stride);
    for(let j=0;j<n;){
      let z=j+1;
      while(z<n&&ids[z]===ids[z-1]+1&&(z-j)*h.stride<8000000)z++;
      const p=h.first+ids[j]*h.stride;
      data.set(new Uint8Array(await file.slice(p,p+(z-j)*h.stride).arrayBuffer()),j*h.stride);
      j=z;
    }
    const section=scanReader.segy(data.buffer,{...h,n,first:0},geometry);
    section.selection={fileTraces:h.n,fileSamples:h.m,first:ids[0]+1,last:ids[n-1]+1,start:sample+1,end:sample+count};
    return section;
  }));
  if(a.t!==b.t||a.keys.some((v,i)=>v!==b.keys[i]))throw Error("Source registration changed. Rescan the pair.");
  const audit=scanReader.inspectPair(a,b,a.keys.some(Boolean)?"IL/XL headers matched":"Paired by position · verify trace order",files,preview);
  if(audit.mismatch||audit.unitsMismatch)throw Error("Coordinate conflict in selection.");
  audit.sourceTraces=Array.from(ids,i=>i+1);
  audit.scanSettings=settings;
  return {a:a.data,b:b.data,keys:a.keys,dt:a.d,first:a.t,audit};
}
if(typeof module!=="undefined")module.exports={scanPair,gatherPair,indexedGrid};
else self.onmessage=async({data:{files,settings,ids,preview}})=>{
  try{
    if(ids){
      const block=await gatherPair(files,settings,ids,preview);
      self.postMessage({block},[...block.a,...block.b].map(row=>row.buffer));
    }else{
      const scan=await scanPair(files,settings,(done,total)=>self.postMessage({done,total}));
      self.postMessage({scan},Object.values(scan).filter(ArrayBuffer.isView).map(v=>v.buffer));
    }
  }catch(e){self.postMessage({error:e.message})}
};
