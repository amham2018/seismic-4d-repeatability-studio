// Independent of the DOM. Positive delay means a later monitor event.
// All offsets use the same interior samples. Center each series before correlation.
function lagAnalysis(x,y,r,dt) {
  const length=x.length-2*r, scores=Array(2*r+1).fill(null);
  const invalid=flag=>({scores,delay:null,peak:null,flag});
  if(length<8)return invalid("short gate");
  let best=-Infinity,imax=-1;
  for(let offset=-r;offset<=r;offset++){
    let xx=0,yy=0,xy=0,mx=0,my=0;
    for(let j=r;j<x.length-r;j++){
      const dx=x[j]-mx,dy=y[j+offset]-my;
      mx+=dx/(j-r+1); my+=dy/(j-r+1);
      xx+=dx*(x[j]-mx); yy+=dy*(y[j+offset]-my); xy+=dx*(y[j+offset]-my);
    }
    if(!(xx>0&&yy>0))continue;
    const rho=Math.max(-1,Math.min(1,xy/(Math.sqrt(xx)*Math.sqrt(yy))));
    scores[offset+r]=rho;
    if(rho>best){best=rho;imax=offset+r}
  }
  if(imax<0)return invalid("no variance");
  const peak={scores,peak:best,delay:null};
  if(!imax||imax===2*r)return {...peak,flag:"search limit"};
  const l=scores[imax-1],u=scores[imax+1],curve=2*best-l-u;
  if(l===null||u===null||curve<1e-8||best<=0)return {...peak,flag:"unresolved"};
  // Reject a second local maximum within 0.02 of the best score.
  for(let i=0;i<scores.length;i++){
    const v=scores[i];
    if(Math.abs(i-imax)>1&&v!==null&&v>=best-.02&&v>=(scores[i-1]??-2)&&v>=(scores[i+1]??-2))
      return {...peak,flag:"ambiguous"};
  }
  return {...peak,delay:(imax-r+(u-l)/(2*curve))*dt,flag:"ok"};
}
function gateSamples(a,b,index,g,shift,coef) {
  const n=g[1]-g[0]+1,x=new Float64Array(n),y=new Float64Array(n),raw=new Float64Array(n);
  const r=coef?(coef.length-1)/2:0;
  for(let j=0;j<n;j++){
    const t=g[0]+j;
    x[j]=a[t][index];
    raw[j]=b[t-shift][index];
    if(coef)for(let p=0;p<coef.length;p++)y[j]+=coef[p]*b[t-shift+r-p][index];
    else y[j]=raw[j];
  }
  return {x,y,raw};
}
function supportCheck(train,test,radius){
  let common=0,overlap=0;
  for(let i=0;i<train.length;i++){
    const a=train[i],b=test[i];
    if(!a||!b)continue;
    common++;
    if(Math.max(a[0],b[0])<=Math.min(a[1],b[1])+2*radius)overlap++;
  }
  return {common,overlap,label:!common?"No shared traces":overlap?"Shared filter support":"Disjoint support"};
}
function quantile(sorted,p){
  if(!sorted.length)return null;
  const t=(sorted.length-1)*p,i=Math.floor(t);
  return sorted[i]+(t-i)*(sorted[Math.ceil(t)]-sorted[i]);
}
function scanSurvey(a,b,result,shift,dt,r,filtered){
  const taps=filtered?result.operator?.coefficients:null;
  return result.ranges.map((g,i)=>{
    if(!g)return null;
    const {x,y}=gateSamples(a,b,i,g,shift,taps);
    const {delay,peak,flag}=lagAnalysis(x,y,r,dt);
    const [nrms,,corr,ratio]=result.rows[i][taps?1:0];
    let power=0,xx=0,yy=0,xy=0;
    for(let j=0;j<x.length;j++){
      power+=(y[j]-x[j])**2;
      xx+=x[j]*x[j];yy+=y[j]*y[j];xy+=x[j]*y[j];
    }
    const gain=yy?xy/yy:null;
    const db=xx&&yy?10*(Math.log10(yy)-Math.log10(xx)):null;
    return {delay,peak,flag,nrms,corr,gain,db,amp:100*(ratio-1),residual:Math.sqrt(power/x.length)};
  });
}
if(typeof module!=="undefined")module.exports={lagAnalysis,gateSamples,supportCheck,quantile,scanSurvey};

// All trial shifts see the same baseline samples. Positive shift delays M.
function bulkAlignment(a,b,start,end,radius,excluded){
  const limit=Math.min(radius,Math.floor((end-start+1)/4));
  const scores=[];
  let best=-Infinity,shift=null;
  for(let z=-limit;z<=limit;z++){
    let aa=0,bb=0,ab=0;
    for(let j=start+limit;j<=end-limit;j++){
      const x=a[j],y=b[j-z];
      for(let i=0;i<x.length;i++){
        if(excluded?.[i])continue;
        aa+=x[i]*x[i];bb+=y[i]*y[i];ab+=x[i]*y[i];
      }
    }
    const r=aa&&bb?Math.max(-1,Math.min(1,ab/Math.sqrt(aa)/Math.sqrt(bb))):null;
    scores.push(r);
    if(r!==null&&(r>best||(r===best&&Math.abs(z)<Math.abs(shift)))){
      shift=z;best=r;
    }
  }
  const boundary=limit>0&&Math.abs(shift)===limit;
  const tied=scores.filter(v=>v!==null&&Math.abs(v-best)<1e-12).length>1;
  const reason=shift===null?'No common energy':!limit?'Gate too short':best<=0?'No positive peak':tied?'Tied peaks':boundary?'Peak at search limit':'';
  return {limit,shift,peak:shift===null?null:best,scores,reason,interior:[start+limit,end-limit]};
}
if(typeof module!=="undefined")module.exports.bulkAlignment=bulkAlignment;
