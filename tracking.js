// Baseline sample coordinates. Local zero-mean normalized cross-correlation.
function eventSign(a,i,j){
  const v=a[j]?.[i],l=a[j-1]?.[i],r=a[j+1]?.[i];
  if(v>0&&v>l&&v>=r)return 1;
  if(v<0&&v<l&&v<=r)return -1;
  return 0;
}
function pickCorrelation(a,i,j,q,t,r){
  if(Math.min(j,t)<r||Math.max(j,t)+r>=a.length)return null;
  let x=0,y=0,xx=0,yy=0,xy=0;
  for(let h=-r;h<=r;h++){
    const u=a[j+h][i],v=a[t+h][q];
    x+=u;y+=v;xx+=u*u;yy+=v*v;xy+=u*v;
  }
  const n=2*r+1,d=Math.sqrt(Math.max(0,xx-x*x/n)*Math.max(0,yy-y*y/n));
  return d?Math.max(-1,Math.min(1,(xy-x*y/n)/d)):null;
}
function snapEvent(a,i,j,sign,step){
  for(let d=0;d<=step;d++)for(const t of [j-d,j+d]){
    const s=eventSign(a,i,t);
    if(s&&(!sign||sign===s))return t;
  }
  return null;
}
function followEvent(a,source,i,expected,opts){
  const {step,radius,cut,low,high}=opts;
  let best=null;
  for(let t=Math.max(low,radius,Math.ceil(expected-step));t<=Math.min(high,a.length-1-radius,expected+step);t++){
    if(eventSign(a,i,t)!==source.sign)continue;
    if(Math.abs(a[t][i])<Math.abs(a[source.j][source.i])*(opts.floor??.2))continue;
    const corr=pickCorrelation(a,source.i,source.j,i,t,radius);
    if(corr===null||corr<cut)continue;
    const rank=corr-.12*Math.abs(t-expected)/step;
    if(!best||rank>best.rank)best={i,j:t,sign:source.sign,corr,rank,kind:"tracked"};
  }
  return best;
}
// For scattered 3D picks, use the closest support in each angular sector.
// Accept only enclosing triangles of limited span and bounded residual dip.
function triangleFill(lines,found,guideAt,x,y,gap,step){
  const closest=Array(8),span=gap+1;
  for(let dy=-gap;dy<=gap;dy++){
    const row=lines[y+dy];
    if(!row)continue;
    for(let dx=-gap;dx<=gap;dx++){
      const dist=dx*dx+dy*dy;
      if(!dist||dist>gap*gap)continue;
      const i=row[x+dx],p=found.get(i);
      if(!p||!Number.isFinite(guideAt(i)))continue;
      const slot=(Math.round(4*Math.atan2(dy,dx)/Math.PI)+8)%8;
      if(!closest[slot]||dist<closest[slot].dist)
        closest[slot]={dx,dy,dist,t:p.j-guideAt(i)};
    }
  }
  const points=closest.filter(Boolean);
  const cross=(a,b)=>a.dx*b.dy-b.dx*a.dy;
  function edge(a,b){
    const length=Math.hypot(a.dx-b.dx,a.dy-b.dy);
    return length<=span&&Math.abs(a.t-b.t)<=step*length;
  }
  let best=Infinity,estimate=null;
  for(let u=0;u<points.length;u++)for(let v=u+1;v<points.length;v++)for(let w=v+1;w<points.length;w++){
    const a=points[u],b=points[v],c=points[w],score=a.dist+b.dist+c.dist;
    if(score>=best)continue;
    const A=cross(b,c),B=cross(c,a),C=cross(a,b);
    if(A<0||B<0||C<0||!(A+B+C)||!edge(a,b)||!edge(b,c)||!edge(c,a))continue;
    best=score;estimate=(A*a.t+B*b.t+C*c.t)/(A+B+C);
  }
  return estimate;
}
// Highest-confidence frontier first, with fixed seeds and no wrap between lines.
function trackSurface({a,lines,seeds,guide,opts}){
  const {low,high,radius,step,sign,cut,mode,gap,threshold}=opts;
  if(![low,high,radius,step,sign,gap].every(Number.isInteger)||low<0||high>=a.length||low>=high||
    radius<1||step<1||gap<0||gap>50||!(cut>=0&&cut<=1)||!(threshold>0&&threshold<=1))
    throw Error("Check the search interval and tracker settings.");
  // Symmetric three-point smoothing suppresses isolated noise extrema without phase shift.
  if(mode!=="fill"&&opts.smooth!==false){
    const raw=a;
    a=raw.map((row,j)=>{
      if(!j||j===raw.length-1)return row;
      const filtered=new Float32Array(row.length);
      for(let i=0;i<row.length;i++)filtered[i]=(raw[j-1][i]+2*row[i]+raw[j+1][i])*.25;
      return filtered;
    });
  }
  const rows=lines.length,cols=lines[0].length,positions=new Map(),found=new Map();
  lines.forEach((line,y)=>line.forEach((i,x)=>positions.set(i,[x,y])));
  const guideAt=i=>guide?guide[i]:0;
  function neighbors(i){
    const [x,y]=positions.get(i);
    return [lines[y][x-1],lines[y][x+1],lines[y-1]?.[x],lines[y+1]?.[x]].filter(q=>q!==undefined);
  }
  for(const [i,j] of mode==="bed"?[]:seeds){
    if(!positions.has(i))continue;
    if(mode==="xc"&&(!Number.isFinite(guideAt(i))||j<low||j>high))continue;
    found.set(i,{i,j,kind:"seed",sign:sign||eventSign(a,i,j)||Math.sign(a[j][i])});
  }
  if(mode==="bed"){
    // Threshold relative to the strongest absolute sample inside the supplied gate.
    const candidates=new Map();
    for(const i of positions.keys()){
      let peak=0;
      for(let j=low;j<=high;j++)peak=Math.max(peak,Math.abs(a[j][i]));
      for(let j=low;j<=high;j++){
        const s=eventSign(a,i,j);
        if(s&&(!sign||s===sign)&&Math.abs(a[j][i])>=peak*threshold){
          candidates.set(i,{i,j,sign:s,kind:"seabed"});break;
        }
      }
    }
    for(const p of candidates.values()){
      let corr=-1;
      for(const q of neighbors(p.i)){
        const other=candidates.get(q);
        if(!other||other.sign!==p.sign||Math.abs(other.j-p.j)>step)continue;
        corr=Math.max(corr,pickCorrelation(a,p.i,p.j,q,other.j,radius)??-1);
      }
      if(corr>=cut)found.set(p.i,{...p,corr});
    }
  }else if(mode==="xc"){
    if(!found.size)throw Error("Pick a seed inside the search interval with valid guide coverage.");
    const heap=[],pending=new Map();
    function extend(p){
      for(const i of neighbors(p.i)){
        if(found.has(i)||!Number.isFinite(guideAt(i)))continue;
        const expected=p.j+guideAt(i)-guideAt(p.i);
        const q=followEvent(a,p,i,expected,opts);
        if(!q)continue;
        q.priority=Math.min(p.priority??1,q.rank);
        if((pending.get(i)?.priority??-Infinity)>=q.priority)continue;
        pending.set(i,q);
        let k=heap.length;
        while(k>0){
          const parent=(k-1)>>1;
          if(heap[parent].priority>=q.priority)break;
          heap[k]=heap[parent];k=parent;
        }
        heap[k]=q;
      }
    }
    for(const p of found.values())extend(p);
    while(heap.length){
      const next=heap[0],end=heap.pop();
      if(heap.length){
        let k=0;
        while(2*k+1<heap.length){
          let child=2*k+1;
          if(heap[child+1]?.priority>heap[child].priority)child++;
          if(heap[child].priority<=end.priority)break;
          heap[k]=heap[child];k=child;
        }
        heap[k]=end;
      }
      if(pending.get(next.i)!==next)continue;
      pending.delete(next.i);found.set(next.i,next);extend(next);
    }
  }
  // Only bridge bracketed holes. Interpolate residuals to the guide, never
  // extrapolate or use a filled bin to grow another fill.
  if(gap){
    const fills=[];
    for(const [i,[x,y]] of positions){
      if(found.has(i)||!Number.isFinite(guideAt(i)))continue;
      const estimates=[];
      for(const [dx,dy] of [[1,0],[0,1],[1,1],[1,-1]]){
        const ends=[];
        for(const dir of [-1,1]){
          for(let d=1;d<=gap;d++){
            const q=lines[y+dy*d*dir]?.[x+dx*d*dir];
            if(q===undefined||!Number.isFinite(guideAt(q)))break;
            if(found.has(q)){ends.push([d,found.get(q).j-guideAt(q)]);break}
          }
        }
        if(ends.length!==2)continue;
        const [[u,left],[v,right]]=ends;
        if(u+v-1>gap||Math.abs(right-left)>step*(u+v))continue;
        estimates.push([(v*left+u*right)/(u+v),1/((u+v)**2*(dx*dx+dy*dy))]);
      }
      if(!estimates.length&&rows>1&&cols>1&&opts.triangles){
        const local=triangleFill(lines,found,guideAt,x,y,gap,step);
        if(local!==null)estimates.push([local,1]);
      }
      if(!estimates.length)continue;
      const values=estimates.map(e=>e[0]);
      if(Math.max(...values)-Math.min(...values)>step)continue;
      const j=Math.round(guideAt(i)+estimates.reduce((s,[v,w])=>s+v*w,0)/estimates.reduce((s,[,w])=>s+w,0));
      if(j>=low&&j<=high)fills.push({i,j,kind:"filled"});
    }
    for(const p of fills)found.set(p.i,p);
  }
  return [...found.values()];
}
if(typeof module!=="undefined")module.exports={trackSurface,pickCorrelation,followEvent,snapEvent,eventSign};
if(typeof WorkerGlobalScope!=="undefined"&&self instanceof WorkerGlobalScope){
  self.onmessage=e=>{
    try{self.postMessage({picks:trackSurface(e.data)})}
    catch(err){self.postMessage({error:err.message})}
  };
}
